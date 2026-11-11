import { forwardRef } from 'react';
import { formatMoneyInput, parseMoneyInput } from '../../utils/jobText';

/**
 * Ô nhập tiền: tự thêm dấu chấm ngăn cách hàng nghìn khi gõ ("25.000"), giá trị trả về là số.
 * @param {object} props
 * @param {number|null} props.value
 * @param {(value: number|null) => void} props.onValueChange
 * Các props còn lại truyền vào <input>.
 */
const MoneyInput = forwardRef(function MoneyInput({ value, onValueChange, className = '', ...rest }, ref) {
  return (
    <div className="input-group">
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className={`form-control ${className}`}
        value={formatMoneyInput(value)}
        onChange={(e) => onValueChange(parseMoneyInput(e.target.value))}
        {...rest}
      />
      <span className="input-group-text" aria-hidden="true">
        đ
      </span>
    </div>
  );
});

export default MoneyInput;
