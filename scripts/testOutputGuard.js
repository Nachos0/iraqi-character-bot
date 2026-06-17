const { isBadOutput } = require('../guards/outputGuard');

const tests = [
  { text: 'شنو الح Walters؟', user: 'شلونك؟', expect: 'bad', reason: 'random English token Walters' },
  { text: 'خويه شنو هالحچي؟ وضحلي شنو تقصد.', user: 'شلونك', expect: 'good', reason: 'clean Iraqi Arabic' },
  { text: 'بالطبع، إليك الخطوات', user: 'أريد مشروع', expect: 'good', reason: 'structurally fine, tone handled by system prompt' },
  { text: 'لا نخليها شوربة: database مخزن و API يجيبلك الطلب.', user: 'شنو الفرق', expect: 'good', reason: 'allowed English tech words' },
  { text: 'Iraqi Walter startup مالتك', user: 'شنو رأيك', expect: 'bad', reason: 'random English mixed with Arabic' },
  { text: 'عالي تعبان، شنو صار؟ لا أتعب نفسي أقولك', user: 'شلونك', expect: 'good', reason: 'valid Arabic with punctuation, not incomplete' },
  { text: 'خوش سؤال. شوف خويه، هاي.', user: 'شلونك', expect: 'good', reason: 'natural Iraqi short reply' },
  { text: 'API و database الفرق بين', user: 'شنو الفرق بين API و database', expect: 'good', reason: 'allowed English technical terms' },
  { text: 'أكو مشكلة؟', user: 'عندي مشكلة', expect: 'good', reason: 'short clean Iraqi' },
  { text: 'هسه وضحت الصورة', user: 'وضحت', expect: 'good', reason: 'short Iraqi expression' },
  { text: 'شوف خويه الموضوع باختصار هذا مشروعي الجديد وهو منصة للخدمات المصغرة', user: 'شنو مشروعك', expect: 'good', reason: 'long natural Arabic without punctuation is valid chat' },
  { text: 'المشكلة بالضبط هي أن المستخدم يريد مني أن أساعد في', user: 'شنو المشكلة', expect: 'bad', reason: 'truncated sentence ends mid-thought with no clear end' },
];

let passed = 0;
let failed = 0;

for (const t of tests) {
  const result = isBadOutput(t.text, t.user);
  const isBad = result.bad;
  const expectedBad = t.expect === 'bad';
  const ok = isBad === expectedBad;

  if (ok) {
    console.log(`PASS: "${t.text.slice(0, 50)}" => ${t.expect} (${t.reason})`);
    passed++;
  } else {
    console.log(`FAIL: "${t.text.slice(0, 50)}" => expected ${t.expect} but got ${isBad ? 'bad' : 'good'} (result: ${result.reason})`);
    failed++;
  }
}

console.log(`\n${passed} passed, ${failed} failed out of ${tests.length} tests`);
process.exit(failed > 0 ? 1 : 0);
