import { api, type ApiSuccess } from "./api";

// What the admin page gets. Employees get only id and name from the server,
// so code that employees use later must not rely on assetCount.
export type Category = { id: number; name: string; assetCount: number };

export async function listCategories(): Promise<Category[]> {
  const response = await api.get<ApiSuccess<Category[]>>("/categories");
  return response.data.data;
}

export async function createCategory(name: string): Promise<Category> {
  const response = await api.post<ApiSuccess<Category>>("/categories", { name });
  return response.data.data;
}

export async function renameCategory(id: number, name: string): Promise<Category> {
  const response = await api.put<ApiSuccess<Category>>(`/categories/${id}`, { name });
  return response.data.data;
}

export async function removeCategory(id: number): Promise<void> {
  await api.delete(`/categories/${id}`);
}
