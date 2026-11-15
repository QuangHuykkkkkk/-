import client from './client';

/** Trang doanh nghiệp công khai (chỉ đơn vị đã xác minh) */
const unwrap = (response) => response.data?.data ?? response.data;

export const listCompanies = (params) => client.get('/companies', { params }).then(unwrap);
export const getCompany = (id) => client.get(`/companies/${id}`).then(unwrap);
