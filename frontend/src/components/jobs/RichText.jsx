import { splitHighlights, toBlocks } from '../../utils/jobText';

/** Dòng chữ có tô vàng từ khoá (<mark>) */
export function Highlighted({ text, keywords }) {
  return splitHighlights(text, keywords).map((part, i) =>
    part.mark ? (
      <mark key={i} className="px-0">
        {part.text}
      </mark>
    ) : (
      <span key={i}>{part.text}</span>
    ),
  );
}

/**
 * Hiển thị văn bản nhiều dòng: đoạn văn + danh sách cho các dòng bắt đầu bằng "- ".
 * @param {object} props
 * @param {string} props.text
 * @param {string[]} [props.highlight]  Từ khoá cần tô vàng
 * @param {string} [props.emptyText]
 */
export default function RichText({ text, highlight = [], emptyText }) {
  const blocks = toBlocks(text);
  if (!blocks.length) return emptyText ? <p className="text-body-secondary fst-italic mb-0">{emptyText}</p> : null;
  return blocks.map((block, i) =>
    block.type === 'ul' ? (
      <ul key={i} className="mb-2">
        {block.lines.map((line, j) => (
          <li key={j}>
            <Highlighted text={line} keywords={highlight} />
          </li>
        ))}
      </ul>
    ) : (
      <p key={i} className="mb-2">
        <Highlighted text={block.lines[0]} keywords={highlight} />
      </p>
    ),
  );
}
