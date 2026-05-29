/**
 * CSV → 참가자 목록 (이름 열 필수, 색상 열 선택)
 * 빈 이름은 '참가자'로 대체합니다.
 */

function stripBom(text) {
  if (text.charCodeAt(0) === 0xfeff) return text.slice(1);
  return text;
}

/**
 * @param {File} file
 * @returns {Promise<Array<{ name: string, color: string | null }>>}
 */
export function parseCSV(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('파일을 읽을 수 없습니다.'));
    reader.onload = (e) => {
      try {
        const raw = stripBom(String(e.target.result ?? ''));
        const lines = raw
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

        if (lines.length === 0) {
          resolve([]);
          return;
        }

        const headerCols = lines[0].split(',').map((c) => c.trim());
        const hasHeader = /^(이름|name|nickname|닉네임)$/i.test(headerCols[0] ?? '');

        let start = 0;
        let nameIdx = 0;
        let colorIdx = -1;

        if (hasHeader) {
          start = 1;
          nameIdx = headerCols.findIndex((h) => /^(이름|name|nickname|닉네임)$/i.test(h));
          if (nameIdx < 0) nameIdx = 0;
          colorIdx = headerCols.findIndex((h) => /^(색|색상|color|colour)$/i.test(h));
        } else if (headerCols.length >= 2) {
          colorIdx = 1;
        }

        const participants = [];
        for (let i = start; i < lines.length; i += 1) {
          const cols = lines[i].split(',').map((c) => c.trim());
          let name = (cols[nameIdx] ?? '').trim();
          if (!name) name = '참가자';

          let color = null;
          if (colorIdx >= 0 && cols[colorIdx]) {
            const c = cols[colorIdx].trim();
            if (c) color = c;
          }

          participants.push({ name, color });
        }

        resolve(participants);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsText(file, 'UTF-8');
  });
}
