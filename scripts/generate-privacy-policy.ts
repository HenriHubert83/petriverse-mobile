import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {PRIVACY_POLICY} from '../src/privacy/privacyPolicy';

const escape=(text:string)=>text.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
const html=`<!doctype html>
<!-- Generated from src/privacy/privacyPolicy.ts with node --import tsx scripts/generate-privacy-policy.ts. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Privacy policy for the Petriverse mobile game by Henri Hubert / AI Engineer Hub.">
  <title>${escape(PRIVACY_POLICY.title)}</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; padding: 24px; font: 17px/1.65 system-ui, sans-serif; color: #e5eed9; background: #102c30; }
    main { max-width: 760px; margin: 32px auto; }
    h1, h2 { color: #d8edb7; line-height: 1.3; }
    h1 { font-size: 2rem; } h2 { font-size: 1.3rem; margin-top: 2rem; }
    a { color: #c1edda; text-underline-offset: 3px; overflow-wrap: anywhere; }
    a:focus-visible { outline: 3px solid #d8edb7; outline-offset: 4px; }
    .date { color: #b7cec5; }
    @media print { body { background: white; color: black; } h1,h2,a,.date { color: black; } }
  </style>
</head>
<body><main>
  <h1>${escape(PRIVACY_POLICY.title)}</h1>
  <p class="date">Effective ${escape(PRIVACY_POLICY.effectiveDate)}</p>
  <p>${escape(PRIVACY_POLICY.introduction)}</p>
${PRIVACY_POLICY.sections.map(section=>`  <section><h2>${escape(section.title)}</h2>\n${section.paragraphs.map(paragraph=>`    <p>${escape(paragraph)}</p>`).join('\n')}\n  </section>`).join('\n')}
  <p><a href="${escape(PRIVACY_POLICY.contactUrl)}">${escape(PRIVACY_POLICY.contactUrl)}</a></p>
</main></body>
</html>
`;
writeFileSync(resolve('docs/privacy-policy.html'),html);
