const { createHtmlExtractor } = require('./clinic-html-sync');

// A fresh collector per application avoids sharing cached data between applicants.
// The existing collector enforces public destinations, robots.txt and crawl delays.
function createApplicationInformationExtractor({ createExtractor = createHtmlExtractor } = {}) {
  return async application => {
    const collector=createExtractor({
    maxPages: 4,
    maxHtmlBytes: 1500000,
    renderJs: false,
    ocr: false,
    maxMedia: 0
    });
    const result=await collector({ sourceOfficialUrl: application.officialUrl, sharedDomain: true });
    return typeof collector.readPage==='function'
      ? require('./clinic-partner-enrichment').enrichExtraction(result,{readPage:collector.readPage,maxPages:14})
      : result;
  };
}

module.exports = { createApplicationInformationExtractor };
