import api from './axios'

export interface RegisterPayload {
  email:    string
  password: string
  fullName: string
  phone?:   string
  address?: {
    street:     string
    city:       string
    state:      string
    postalCode: string
    country?:   string
  }
  otp?: string
}

export interface LoginPayload {
  email:    string
  password: string
  otp?:     string
}

export interface UserProfile {
  userId:     number
  email:      string
  role:       'CUSTOMER' | 'LIBRARIAN'
  isActive:   boolean
  createdAt:  string
  customerId?: number
  librarianId?: number
  fullName:   string
  phone?:     string
  employeeCode?: string
  branch?:    { id: number; name: string } | null
  address?:   {
    street:     string
    city:       string
    state:      string
    postalCode: string
    country:    string
  } | null
}

export const authApi = {
  register: (data: RegisterPayload) =>
    api.post<{ status: number; data: UserProfile }>('/auth/register', data),

  login: (data: LoginPayload) =>
    api.post<{ status: number; data: { id: number; email: string; role: string } }>('/auth/login', data),

  sendOtp: (email: string) =>
    api.post<{ status: number; message: string }>('/auth/send-otp', { email }),

  verifyOtp: (email: string, otp: string) =>
    api.post<{ status: number; message: string }>('/auth/verify-otp', { email, otp }),

  logout: () =>
    api.post('/auth/logout'),

  me: () =>
    api.get<{ status: number; data: UserProfile }>('/auth/me'),

  updateProfile: (data: Partial<Pick<RegisterPayload, 'fullName' | 'phone' | 'address'>>) =>
    api.patch<{ status: number; data: UserProfile }>('/profile', data),
}
