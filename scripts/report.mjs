import { readFileSync, writeFileSync, existsSync } from 'node:fs';
if (!existsSync('test-report.json')) { console.log('no test-report.json yet'); process.exit(0); }
const r = JSON.parse(readFileSync('test-report.json', 'utf8'));
const suites = r.suites || []; const rows = [];
const walk = s => { (s.specs || []).forEach(sp => rows.push(`| ${sp.title} | ${sp.ok ? '✅ 通过' : '❌ 失败'} |`)); (s.suites || []).forEach(walk); };
suites.forEach(walk);
writeFileSync('TEST-REPORT.md', `# Phone 18 Concept 测试报告\n\n生成时间：${new Date().toISOString()}\n\n| E2E 用例 | 结果 |\n|---|---|\n${rows.join('\n')}\n`);
console.log('TEST-REPORT.md written', rows.length, 'cases');
