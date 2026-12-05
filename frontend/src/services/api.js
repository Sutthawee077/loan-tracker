import { staticDemoApi } from './staticDemoApi';

const TOKEN_STORAGE_KEY = 'loan_tracker_jwt';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function getStoredToken() {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function clearStoredToken() {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function request(path, options = {}) {
  const { method = 'GET', body, auth = true } = options;
  const headers = {
    'Content-Type': 'application/json',
  };

  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    if (response.status === 401 && auth) {
      clearStoredToken();
      if (unauthorizedHandler) {
        unauthorizedHandler(data?.error || 'เซสชันหมดอายุ กรุณากรอกรหัส PIN ใหม่');
      }
    }
    const err = new Error(data?.error || `เกิดข้อผิดพลาด (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

const serverApi = {
  getAuthConfig() {
    return request('/api/auth/config', { auth: false });
  },
  verifyPin(pin) {
    return request('/api/auth/verify', {
      method: 'POST',
      body: { pin },
      auth: false,
    });
  },
  getSession() {
    return request('/api/auth/session');
  },
  listPasskeys() {
    return request('/api/auth/passkeys');
  },
  getPasskeyRegisterOptions() {
    return request('/api/auth/passkeys/register/options', {
      method: 'POST',
    });
  },
  verifyPasskeyRegister(payload) {
    return request('/api/auth/passkeys/register/verify', {
      method: 'POST',
      body: payload,
    });
  },
  deletePasskey(credentialId) {
    return request(`/api/auth/passkeys/${encodeURIComponent(credentialId)}`, {
      method: 'DELETE',
    });
  },
  getPasskeyLoginOptions() {
    return request('/api/auth/passkeys/login/options', {
      method: 'POST',
      auth: false,
    });
  },
  verifyPasskeyLogin(payload) {
    return request('/api/auth/passkeys/login/verify', {
      method: 'POST',
      body: payload,
      auth: false,
    });
  },
  getLoans({ search = '', status = 'ALL' } = {}) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status && status !== 'ALL') params.set('status', status);
    const qs = params.toString();
    return request(`/api/loans${qs ? `?${qs}` : ''}`);
  },
  createLoan(payload) {
    return request('/api/loans', {
      method: 'POST',
      body: payload,
    });
  },
  updateLoan(id, payload) {
    return request(`/api/loans/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
  },
  markLoanPaid(id, paymentType = 'BOTH') {
    return request(`/api/loans/${encodeURIComponent(id)}/pay`, {
      method: 'PATCH',
      body: { payment_type: paymentType },
    });
  },
  toggleInstallment(loanId, installmentNo) {
    return request(
      `/api/loans/${encodeURIComponent(loanId)}/installments/${encodeURIComponent(installmentNo)}/toggle`,
      {
        method: 'PATCH',
      }
    );
  },
  deleteLoan(id) {
    return request(`/api/loans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  resetDemoData() {
    return request('/api/loans/demo-reset', {
      method: 'POST',
    });
  },
  triggerDemoDailyReminder(round = 'morning') {
    return request('/api/jobs/demo-daily-reminder', {
      method: 'POST',
      body: { round },
    });
  },
  getDemoLineLogs() {
    return request('/api/jobs/demo-line-logs');
  },
};

export const api = IS_STATIC_DEMO ? staticDemoApi : serverApi;
