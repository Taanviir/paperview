# Spreadsheets

Spreadsheets have their sheets in a bar at the bottom, which stays while you scroll. **Ctrl+Page Up** and **Ctrl+Page Down** go through them, each keeps its place, and the file opens again on the one you left. Two workbooks compared share one bar, with a dot on each sheet that differs.

## Finding your way in a spreadsheet

Click a cell, and the bar at the bottom says what you can do with it. Double-click does it at once, and a right-click lists everything. The file itself never changes.

- **Only this value.** Leaves the rows that have the same in that column. Do it again in another column to narrow it further. Each one is a tag in the bar over the sheet: click it, or press Esc, to bring the other rows back.
- **Where from?** Says in words how a total is worked out, such as "Adds up Price in Bookings where Status is Open", and lights up the cells it reads. **Show them** goes to those on another sheet. A formula that's hard to put in words shows as it is.
- **Several cells.** Drag over them, or click one and Shift+click another. The bar gives their sum, average and count. Ctrl+C copies them so that they paste into Excel as cells. Ctrl+A picks them all.
- **A row like a page.** Click its number and it opens at the side, each value under its column's heading. ↑ and ↓ go to the next row, Esc closes it. Text in it can be selected and copied in part.

Leaving only some rows needs column headings. In a sheet where Paperview finds none, it isn't offered. A value that's in merged cells counts for the first row of them.

## How they look

They show with column letters and row numbers, merged cells, column widths and the number formats from the file. In .xlsx and .xlsm files the cells also keep their colours, bold and italic text, borders and alignment, and pale colours go darker in the dark theme. So do colours that depend on a cell's value, when a rule compares cells or uses a formula. Colour scales, data bars, charts and pictures aren't shown.

A file made by a script can hold formulas with no results saved. Paperview works out the common ones, such as SUM, COUNTIFS and IF, and shows the formula itself for the others. A very large sheet shows its first 5,000 rows.

Long text wraps instead of making a column very wide. The heading row stays in view as you scroll: the rows frozen in Excel, or the first row that looks like headings.

Drag the edge of a column's letter to make the column wider or narrower, and double-click it to go back. This changes only what you see, not the file, and lasts until you close it.
