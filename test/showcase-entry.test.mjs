import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('visitors can discover Saffron Yard from the shared street',()=>{
  assert.match(home,/<a\b[^>]*href="\.\/src\/showcase\/"[^>]*>[^<]*Saffron Yard/i);
});
