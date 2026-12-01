import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvCell, toCsv } from '../src/http/csv.js';

test('plain values are written as they are, and empty values as nothing', () => {
  assert.equal(csvCell('hello'), 'hello');
  assert.equal(csvCell(42), '42');
  assert.equal(csvCell(0), '0');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(undefined), '');
});

test('commas, quotes and line breaks put the cell in quotes and double the inner quotes', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line1\nline2'), '"line1\nline2"');
});

test('a cell that could run as a spreadsheet formula gets a leading apostrophe', () => {
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('+SUM(A1)'), "'+SUM(A1)");
  assert.equal(csvCell('-5'), "'-5");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('=HYPERLINK("http://x","y")'), '"\'=HYPERLINK(""http://x"",""y"")"');
  assert.equal(csvCell('a=b'), 'a=b');
});

test('toCsv writes the header and the rows, each line ending with CRLF', () => {
  assert.equal(toCsv(['a', 'b'], [[1, 'x,y'], [2, null]]), 'a,b\r\n1,"x,y"\r\n2,\r\n');
  assert.equal(toCsv(['a'], []), 'a\r\n');
});
