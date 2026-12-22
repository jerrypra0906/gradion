import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, AuthResponse, ApiResponse, apiClient, AUTH_TOKEN_KEY } from '@/lib/api';

const LEGACY_AUTH_TOKEN_KEY = 'langkahkecil_token';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Adopt a session obtained outside the password flow (e.g. biometric sign-in). */
  setSession: (token: string, user: User) => void;
  register: (
    name: string,
    email: string,
    password: string,
    role: 'admin' | 'therapist' | 'parent',
    phone_number: string,
    referral_code?: string,
    acceptTerms?: boolean,
    language?: 'id' | 'en'
  ) => Promise<string>;
  logout: () => void;
  fetchCurrentUser: () => Promise<void>;
  /** Refresh which pages this user's role may open. */
  loadPageAccess: () => Promise<void>;
  /** Throws an Error with code 'terms_required' when a new account needs the Terms + Privacy agreement. */
  loginWithGoogle: (credential: string, options?: { acceptTerms?: boolean; language?: 'id' | 'en' }) => Promise<void>;
  verifyEmail: (token: string) => Promise<string>;
  resendVerification: (email: string) => Promise<string>;
  forgotPassword: (email: string) => Promise<string>;
  resetPassword: (token: string, newPassword: string) => Promise<string>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,

      login: async (email: string, password: string) => {
        try {
          const response = await apiClient.post<ApiResponse<AuthResponse>>('/auth/login', {
            email,
            password,
          });

          if (response.data.success && response.data.data) {
            const { token, user } = response.data.data;
            localStorage.setItem(AUTH_TOKEN_KEY, token);
            localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
            set({
              user,
              token,
              isAuthenticated: true,
            });
          } else {
            throw new Error(response.data.error || 'Login failed');
          }
        } catch (error: any) {
          throw new Error(error.response?.data?.error || 'Login failed');
        }
      },

      setSession: (token: string, user: User) => {
        localStorage.setItem(AUTH_TOKEN_KEY, token);
        localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
        set({ user, token, isAuthenticated: true });
      },

      register: async (
        name: string,
        email: string,
        password: string,
        role: 'admin' | 'therapist' | 'parent',
        phone_number: string,
        referral_code?: string,
        acceptTerms?: boolean,
        language?: 'id' | 'en'
      ) => {
        try {
          const response = await apiClient.post<ApiResponse<{ message: string }>>('/auth/register', {
            name,
            email,
            password,
            role,
            phone_number,
            referral_code,
            accept_terms: acceptTerms === true,
            language,
          });

          if (response.data.success && response.data.data) {
            return response.data.data.message || 'Registration successful. Please verify your email.';
          }
          throw new Error(response.data.error || 'Registration failed');
        } catch (error: any) {
          throw new Error(error.response?.data?.error || 'Registration failed');
        }
      },

      logout: () => {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        });
      },

      fetchCurrentUser: async () => {
        try {
          const response = await apiClient.get<ApiResponse<User>>('/auth/me');
          if (response.data.success && response.data.data) {
            set({
              user: { ...response.data.data, page_access: get().user?.page_access },
              isAuthenticated: true,
            });
          }
        } catch (error) {
          get().logout();
        }
      },

      loadPageAccess: async () => {
        const response = await apiClient.get<ApiResponse<{ pages: string[] }>>('/role-access/me');
        const pages = response.data.data?.pages;
        const user = get().user;
        if (!user || !pages) return;
        // Same list → keep the same object, so pages don't refetch for nothing.
        if (user.page_access?.join() === pages.join()) return;
        set({ user: { ...user, page_access: pages } });
      },

      loginWithGoogle: async (credential: string, options?: { acceptTerms?: boolean; language?: 'id' | 'en' }) => {
        try {
          const response = await apiClient.post<ApiResponse<AuthResponse>>('/auth/google', {
            credential,
            accept_terms: options?.acceptTerms === true,
            language: options?.language,
          });

          if (response.data.success && response.data.data) {
            const { token, user } = response.data.data;
            localStorage.setItem(AUTH_TOKEN_KEY, token);
            localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
            set({
              user,
              token,
              isAuthenticated: true,
            });
          } else {
            throw new Error(response.data.error || 'Google login failed');
          }
        } catch (error: any) {
          const err = new Error(error.response?.data?.error || 'Google login failed') as Error & { code?: string };
          err.code = error.response?.data?.code;
          throw err;
        }
      },

      verifyEmail: async (token: string) => {
        try {
          const response = await apiClient.post<ApiResponse<{ message: string }>>('/auth/verify-email', {
            token,
          });

          if (response.data.success && response.data.data) {
            return response.data.data.message || 'Email verified successfully.';
          }
          throw new Error(response.data.error || 'Verification failed');
        } catch (error: any) {
          throw new Error(error.response?.data?.error || 'Verification failed');
        }
      },

      resendVerification: async (email: string) => {
        try {
          const response = await apiClient.post<ApiResponse<{ message: string }>>(
            '/auth/resend-verification',
            { email }
          );

          if (response.data.success && response.data.data) {
            return response.data.data.message || 'Verification email sent.';
          }
          throw new Error(response.data.error || 'Unable to resend verification email');
        } catch (error: any) {
          throw new Error(error.response?.data?.error || 'Unable to resend verification email');
        }
      },

      forgotPassword: async (email: string) => {
        try {
          const response = await apiClient.post<ApiResponse<{ message: string }>>(
            '/auth/forgot-password',
            { email }
          );

          if (response.data.success && response.data.data) {
            return response.data.data.message || 'If an account exists, a password reset link has been sent.';
          }
          throw new Error(response.data.error || 'Unable to process password reset request');
        } catch (error: any) {
          throw new Error(error.response?.data?.error || 'Unable to process password reset request');
        }
      },

      resetPassword: async (token: string, newPassword: string) => {
        try {
          const response = await apiClient.post<ApiResponse<{ message: string }>>(
            '/auth/reset-password',
            { token, newPassword }
          );

          if (response.data.success && response.data.data) {
            return response.data.data.message || 'Password reset successfully.';
          }
          throw new Error(response.data.error || 'Unable to reset password');
        } catch (error: any) {
          throw new Error(error.response?.data?.error || 'Unable to reset password');
        }
      },
    }),
    {
      name: 'gradion-auth',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

