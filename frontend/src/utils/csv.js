/**
 * Tách nội dung CSV thành mảng dòng → mảng ô. Hỗ trợ ô trong dấu ngoặc kép ("a, b") và "" thoát.
 * Bỏ BOM đầu file và dòng trống.
 * @param {string} text
 * @returns {string[][]}
 */
export const parseCsv = (text) =>
  String(text)
    .replace(/^\s+/, '') // bỏ BOM / khoảng trắng đầu tệp
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const cells = [];
      let current = '';
      let quoted = false;
      for (let i = 0; i < line.length; i += 1) {
        const char = line[i];
        if (quoted && char === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (char === '"') {
          quoted = !quoted;
        } else if (char === ',' && !quoted) {
          cells.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      cells.push(current.trim());
      return cells;
    });
