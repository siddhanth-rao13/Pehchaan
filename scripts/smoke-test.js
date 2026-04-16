const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { app } = require('../backend/server');
const { generateSite } = require('../backend/generator');

async function requestJson(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, options);
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

async function run() {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const health = await requestJson(baseUrl, '/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'Pehchaan is running!');

    const missingBuild = await requestJson(baseUrl, '/generate-site', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(missingBuild.status, 400);

    const sessionId = 'smoke_test_session';
    const businessData = {
      business_name: 'Smoke Test Bakery',
      category: 'Bakery',
      tagline: 'Fresh <cakes>',
      products: ['Cakes', 'Puffs', '<script>alert(1)</script>'],
      location: 'Secunderabad',
      hours: '10am to 7pm',
      contact: '9999999999',
      whatsapp: '9999999999',
      description: 'Daily bakes',
      language_detected: 'hi'
    };

    const build = await requestJson(baseUrl, '/generate-site', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, businessData })
    });
    assert.equal(build.status, 200);
    assert.equal(build.data.outputUrl, `/output/sites/${sessionId}/index.html`);

    const builtFile = path.join(__dirname, '..', 'output', 'sites', sessionId, 'index.html');
    assert.ok(fs.existsSync(builtFile));
    const html = fs.readFileSync(builtFile, 'utf8');
    assert.ok(html.includes('Smoke Test Bakery'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('\\u003cscript\\u003ealert(1)\\u003c/script\\u003e'));

    const preview = generateSite(businessData);
    assert.ok(preview.includes('\\u003ccakes\\u003e'));

    console.log('Smoke test passed');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((error) => {
  console.error('Smoke test failed:', error);
  process.exit(1);
});
