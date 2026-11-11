/**
 * Lấy dữ liệu từ response Axios.
 * Backend bọc dạng { success, message, data } → trả về `data`.
 * Mock / API trả thẳng đối tượng → trả nguyên body (kể cả khi đối tượng có trường tên "data").
 * @param {{ data: any }} response
 */
export const unwrap = (response) => {
  const body = response.data;
  const isEnvelope = body && typeof body === 'object' && !Array.isArray(body) && 'success' in body && 'data' in body;
  return isEnvelope ? body.data : body;
};

export default unwrap;
