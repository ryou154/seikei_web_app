const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const helper = () =>
  import(
    "data:text/javascript;base64," +
      fs
        .readFileSync(require.resolve("../clinic-postal-code.js"))
        .toString("base64")
  );
const response = (
  rows = [{ address1: "大阪府", address2: "大阪市北区", address3: "角田町" }],
) => ({ ok: true, json: async () => ({ status: 200, results: rows }) });
function fields() {
  const names = [
      "clinic-postal-code",
      "clinic-address",
      "postal-search",
      "postal-search-status",
      "postal-candidates",
      "postal-candidates-label",
    ],
    nodes = {};
  for (const name of names)
    nodes[name] = {
      value: "",
      disabled: false,
      hidden: false,
      textContent: "",
      children: [],
      listeners: {},
      addEventListener(k, f) {
        this.listeners[k] = f;
      },
      replaceChildren() {
        this.children = [];
      },
      append(v) {
        this.children.push(v);
      },
    };
  nodes["clinic-postal-code"].value = "５３０－００１７";
  return {
    nodes,
    doc: { getElementById: (id) => nodes[id], createElement: () => ({}) },
  };
}
test("postal input supports full-width digits and hyphens but rejects incomplete or malformed codes", async () => {
  const { normalizePostalCode, postalAddresses } = await helper();
  assert.equal(normalizePostalCode("〒５３０－００１７"), "5300017");
  for (const value of ["123", "a5300017", "53000170"])
    assert.throws(() => normalizePostalCode(value));
  assert.deepEqual(postalAddresses({ status: 200, results: null }), []);
  assert.throws(() => postalAddresses({ status: 500 }));
  assert.deepEqual(
    postalAddresses({
      status: 200,
      results: [
        {
          address1: "大阪府",
          address2: "大阪市北区",
          address3: "以下に掲載がない場合",
        },
      ],
    }),
    ["大阪府大阪市北区"],
  );
});
test("search fills an empty address while protecting an address typed during the request", async () => {
  const { setupPostalSearch } = await helper();
  const { doc, nodes } = fields();
  const ui = setupPostalSearch(doc, async (url, options) => {
    assert.ok(url.includes("zipcode=5300017"));
    assert.equal(options.credentials, "omit");
    return response();
  });
  await ui.search();
  assert.equal(nodes["clinic-address"].value, "大阪府大阪市北区角田町");
  assert.equal(nodes["clinic-postal-code"].value, "530-0017");
  nodes["clinic-address"].value = "入力済みの番地・建物名";
  await ui.search();
  assert.equal(nodes["clinic-address"].value, "入力済みの番地・建物名");
  assert.equal(nodes["postal-candidates-label"].hidden, false);
  nodes["postal-candidates"].value = "大阪府大阪市北区角田町";
  nodes["postal-candidates"].listeners.change();
  assert.equal(nodes["clinic-address"].value, "大阪府大阪市北区角田町");
});
test("late postal responses never overwrite a different postcode or an edited address", async () => {
  const { setupPostalSearch } = await helper();
  const { doc, nodes } = fields();
  let resolve;
  const ui = setupPostalSearch(doc, () => new Promise((r) => (resolve = r)));
  const pending = ui.search();
  nodes["clinic-postal-code"].value = "1000001";
  nodes["clinic-postal-code"].listeners.input();
  nodes["clinic-address"].value = "東京都の手入力住所";
  resolve(response());
  await pending;
  assert.equal(nodes["clinic-address"].value, "東京都の手入力住所");
  assert.equal(nodes["postal-search"].disabled, false);
});
