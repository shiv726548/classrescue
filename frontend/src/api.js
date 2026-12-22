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
    const err = new Error(
      (data && typeof data.detail === "string" && data.detail) ||
        `Request failed (${res.status})`
    );
    err.status = res.status;
    throw err;
  }
  return data;
}

export function login(accessCode) {
  return request("/api/login", {
    method: "POST",
    body: JSON.stringify({ access_code: accessCode }),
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
