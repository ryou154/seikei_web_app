// Build an immutable Git snapshot and preserve the live Cloud Run configuration.
const fs = require('node:fs/promises');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {GoogleAuth} = require('google-auth-library');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'data/clinic-html-report-partner-release');
const project = 'project-9e754eaa-8fe7-4918-87c', region = 'asia-northeast1';
const name = `projects/${project}/locations/${region}/services/seikei-web-app`;
const buildBase = `https://cloudbuild.googleapis.com/v1/projects/${project}/locations/${region}/builds`;
async function main() {
  await fs.mkdir(dir, {recursive:true});
  const client = await new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']}).getClient();
  const api = async (url, options={}) => (await client.request({url,...options})).data;
  const save = (file, data) => fs.writeFile(path.join(dir,file), JSON.stringify(data,null,2));
  const read = async file => JSON.parse(await fs.readFile(path.join(dir,file),'utf8'));
  const mode = process.argv[2];
  if (mode === '--build') {
    if (execFileSync('git',['status','--porcelain'],{cwd:root}).toString().trim()) throw Error('Commit all source changes first');
    const commit = execFileSync('git',['rev-parse','HEAD'],{cwd:root}).toString().trim();
    const service = await api(`https://run.googleapis.com/v2/${name}`);
    if (service.template.containers.length !== 1) throw Error('Unexpected container configuration');
    await save('base.json', service);
    const archive = path.join(dir,'source.tgz');
    execFileSync('git',['archive','--format=tar.gz','-o',archive,'HEAD'],{cwd:root});
    const bucket = `run-sources-${project}-${region}`, object = `clinic-partner/${commit}-${Date.now()}.tgz`;
    await api(`https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(object)}`,{method:'POST',headers:{'Content-Type':'application/gzip'},data:await fs.readFile(archive)});
    const image = `asia-northeast1-docker.pkg.dev/${project}/cloud-run-source-deploy/seikei-web-app:partner-${commit.slice(0,12)}`;
    const operation = await api(buildBase,{method:'POST',data:{source:{storageSource:{bucket,object}},steps:[{name:'gcr.io/cloud-builders/docker',args:['build','-t',image,'.']}],images:[image],timeout:'1200s',options:{logging:'CLOUD_LOGGING_ONLY'}}});
    const id = operation.metadata?.build?.id;
    if (!id) throw Error('Missing build ID');
    await save('build.json',{id,image,commit});
    console.log(JSON.stringify({id,image,commit,status:operation.metadata.build.status}));
  } else if (mode === '--status') {
    const build = await read('build.json'), result = await api(`${buildBase}/${build.id}`);
    const digest = result.results?.images?.[0]?.digest;
    if (result.status === 'SUCCESS') await save('built.json',{...build,digest});
    console.log(JSON.stringify({status:result.status,digest,failure:result.failureInfo?.detail,logUrl:result.logUrl}));
  } else if (mode === '--deploy') {
    const built = await read('built.json'), base = await read('base.json');
    if (!built.digest?.startsWith('sha256:')) throw Error('Successful pinned build required');
    const service = await api(`https://run.googleapis.com/v2/${name}`);
    if (service.etag !== base.etag) throw Error('Production changed since build preparation');
    if (service.traffic.length !== 1 || service.traffic[0].percent !== 100) throw Error('Unexpected traffic allocation');
    const containers = structuredClone(service.template.containers);
    containers[0].image = built.image.split(':partner-')[0] + '@' + built.digest;
    containers[0].env = (containers[0].env || []).filter(e => !['CLINIC_PARTNER_ENABLE_FIRESTORE','CLINIC_PARTNER_SANDBOX_ID'].includes(e.name));
    containers[0].env.push({name:'CLINIC_PARTNER_ENABLE_FIRESTORE',value:'true'});
    const operation = await api(`https://run.googleapis.com/v2/${name}?updateMask=template.containers,traffic`,{method:'PATCH',data:{name,etag:service.etag,template:{containers},traffic:[{type:'TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST',percent:100}]}});
    await save('operation.json',{name:operation.name,commit:built.commit,image:containers[0].image});
    console.log(JSON.stringify({operation:operation.name,done:operation.done||false}));
  } else if (mode === '--operation') {
    const operation = await read('operation.json'), result = await api(`https://run.googleapis.com/v2/${operation.name}`);
    console.log(JSON.stringify({done:result.done||false,error:result.error?.message,revision:result.response?.latestReadyRevision,uri:result.response?.uri}));
  } else throw Error('Use --build, --status, --deploy, or --operation');
}
main().catch(e=>{console.error(JSON.stringify({error:e.response?.data?.error?.message || e.message,status:e.response?.status}));process.exitCode=1;});
