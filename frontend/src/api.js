async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (data && typeof data.detail === "string") {
      message = data.detail;
    } else if (data && Array.isArray(data.detail) && data.detail[0]?.msg) {
      message = data.detail[0].msg;
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function loginWithEmail(email, password) {
  return request("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function loginWithAccessCode(accessCode) {
  return request("/api/login", {
    method: "POST",
    body: JSON.stringify({ access_code: accessCode }),
  });
}

export function signupAccount({ name, email, password, confirmPassword, inviteCode }) {
  return request("/api/signup", {
    method: "POST",
    body: JSON.stringify({
      name,
      email,
      password,
      confirm_password: confirmPassword,
      invite_code: inviteCode,
    }),
  });
}

export function logout() {
  return request("/api/logout", { method: "POST" });
}

export function fetchState() {
  return request("/api/state", { method: "GET" });
}

export function previewMessage(message) {
  return request("/api/message", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export function applyPreview(previewId) {
  return request("/api/apply", {
    method: "POST",
    body: JSON.stringify({ preview_id: previewId }),
  });
}

export function undoLast() {
  return request("/api/undo", { method: "POST" });
}

export function resetAll() {
  return request("/api/reset", { method: "POST" });
}
