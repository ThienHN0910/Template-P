export const goldenI18nMessages = {
  en: {
    brand: 'Template-P App',
    navDashboard: 'Dashboard',
    navAdmin: 'Admin RBAC',
    navProfile: 'Profile',
    logout: 'Sign out',
    darkMode: 'Dark',
    lightMode: 'Light',
    signInTitle: 'Sign in',
    signUpTitle: 'Create account',
    dashboardTitle: 'Dashboard',
    adminTitle: 'Admin RBAC',
    profileTitle: 'Profile',
    searchPlaceholder: 'Search products...',
    createProduct: 'Create product',
    saveChanges: 'Save changes',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    uploadImage: 'Upload image',
    emptyProducts: 'No products yet. Create the first one below.',
    prevPage: 'Previous',
    nextPage: 'Next',
    updateProfile: 'Update profile',
    changePassword: 'Change password',
    rolesUpdated: 'User roles updated.',
    profileUpdated: 'Profile updated.',
    passwordChanged: 'Password changed.',
    productCreated: 'Product created.',
    productUpdated: 'Product updated.',
    productDeleted: 'Product deleted.',
    imageUploaded: 'Image uploaded.',
  },
  vi: {
    brand: 'Template-P App',
    navDashboard: 'Bảng điều khiển',
    navAdmin: 'Quản trị RBAC',
    navProfile: 'Hồ sơ',
    logout: 'Đăng xuất',
    darkMode: 'Tối',
    lightMode: 'Sáng',
    signInTitle: 'Đăng nhập',
    signUpTitle: 'Tạo tài khoản',
    dashboardTitle: 'Bảng điều khiển',
    adminTitle: 'Quản trị RBAC',
    profileTitle: 'Hồ sơ cá nhân',
    searchPlaceholder: 'Tìm kiếm sản phẩm...',
    createProduct: 'Tạo sản phẩm',
    saveChanges: 'Lưu thay đổi',
    cancel: 'Hủy',
    edit: 'Sửa',
    delete: 'Xóa',
    uploadImage: 'Tải ảnh lên',
    emptyProducts: 'Chưa có sản phẩm nào. Hãy tạo sản phẩm đầu tiên bên dưới.',
    prevPage: 'Trang trước',
    nextPage: 'Trang sau',
    updateProfile: 'Cập nhật hồ sơ',
    changePassword: 'Đổi mật khẩu',
    rolesUpdated: 'Đã cập nhật vai trò người dùng.',
    profileUpdated: 'Đã cập nhật hồ sơ.',
    passwordChanged: 'Đã đổi mật khẩu.',
    productCreated: 'Đã tạo sản phẩm.',
    productUpdated: 'Đã cập nhật sản phẩm.',
    productDeleted: 'Đã xóa sản phẩm.',
    imageUploaded: 'Đã tải ảnh lên.',
  },
} as const;

export function renderGoldenI18nTs(): string {
  const formatLocale = (obj: Record<string, string>) =>
    Object.entries(obj)
      .map(([k, v]) => `    ${k}: '${v}',`)
      .join('\n');

  return `export type Locale = 'en' | 'vi';

export const LOCALE_STORAGE_KEY = 'template-p.locale';

export const messages = {
  en: {
${formatLocale(goldenI18nMessages.en)}
  },
  vi: {
${formatLocale(goldenI18nMessages.vi)}
  },
} as const;

export type MessageKey = keyof typeof messages.en;

export function getInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  return saved === 'vi' ? 'vi' : 'en';
}

export function setStoredLocale(locale: Locale): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  }
}

export function translate(locale: Locale, key: MessageKey): string {
  return messages[locale][key] ?? messages.en[key];
}
`;
}
