// How a spreadsheet's cells look, read from the parts of a small .xlsx written out here.
const assert = require('assert');

const styles = `<styleSheet>
  <fonts><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="22"/><color theme="4"/><name val="Courier New"/></font><font><b val="0"/><sz val="11"/><name val="x&quot;;} body{display:none"/></font></fonts>
  <fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5B3FA0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="red;} body{display:none"/></patternFill></fill></fills>
  <borders><border/><border><left/><right/><top/><bottom style="thin"><color rgb="FF112233"/></bottom></border></borders>
  <cellXfs><xf fontId="0" fillId="0" borderId="0"/><xf fontId="1" fillId="1" borderId="1"><alignment horizontal="center" wrapText="1"/></xf>
    <xf fontId="2" fillId="2" borderId="0"/></cellXfs></styleSheet>`;
const parts = {
  'xl/workbook.xml': '<workbook><sheets><sheet name="One" r:id="rId7"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId7" Target="worksheets/sheet3.xml"/></Relationships>',
  'xl/styles.xml': styles,
  'xl/worksheets/sheet3.xml': `<x:worksheet><x:sheetViews><x:sheetView showGridLines="0"><x:pane ySplit="2" state="frozen"/></x:sheetView></x:sheetViews>
    <x:sheetData><x:row r="1"><x:c r="A1" s="1"><x:v>1</x:v></x:c><x:c r="B1" s="2"><x:v>1</x:v></x:c></x:row><x:row r="2"><x:c r="A2" s="0"><x:v>1</x:v></x:c><x:c r="B2"><x:v>1</x:v></x:c></x:row></x:sheetData></x:worksheet>`,
};

(async () => {
  const { readLook } = await import('../src/renderer/sheet-look.mjs');
  const look = readLook((name) => parts[name], 0);
  assert.strictEqual(look.frozenRows, 2);
  assert.strictEqual(look.grid, false);
  const css = look.cssAt(0, 0);
  for (const want of ['font-family: "Courier New"', 'background: #5B3FA0', 'color: #4472C4', 'font-weight: 600', 'text-align: center', 'border-bottom: 1px solid light-dark(#112233']) assert(css.includes(want), `${want} in: ${css}`);
  assert.strictEqual(look.lookAt(0, 0).wrap, true);
  assert.strictEqual(look.cssAt(1, 1), '', 'a plain cell has no style');
  // Whatever a file says, only colours and font names reach the page's style sheet.
  assert.strictEqual(look.cssAt(0, 1), 'font-family: "x bodydisplay:none"');
  assert.strictEqual(readLook(() => undefined, 0), null, 'a file without these parts is drawn plain');
  console.log('ok - spreadsheet cells keep their colours, bold, borders and frozen rows');
})();
