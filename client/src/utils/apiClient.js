const rawBase = import.meta.env.VITE_API_ADDRESS || "http://localhost:5000/api/";
const BASE_URL = typeof rawBase === "string" ? rawBase.trim() : "http://localhost:5000/api/";

let refreshPromise = null;

/**
 * Decode JWT payload locally (no network cost) and check if expired
 * or within a proportional buffer (up to `maxBufferSeconds`, or 20% of token lifetime).
 */
const isTokenExpired = (token, maxBufferSeconds = 15) => {
    try {
        const parts = String(token).split(".");
        if (parts.length !== 3) return false;
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const payload = JSON.parse(atob(base64));
        if (!payload?.exp) return false;
        const lifetimeSec = payload.iat ? Math.max(0, payload.exp - payload.iat) : maxBufferSeconds;
        const bufferSec = Math.min(maxBufferSeconds, Math.floor(lifetimeSec * 0.2));
        return payload.exp * 1000 <= Date.now() + bufferSec * 1000;
    } catch {
        return false;
    }
};

const createApiError = (message, options = {}) => {
    const err = new Error(message || "Something went wrong. Please try again.");
    err.isApiError = true;
    err.status = options.status;
    err.payload = options.payload;
    err.code = options.code;
    return err;
};

const joinUrl = (baseUrl, path) => {
    if (!baseUrl) {
        throw createApiError("API server URL is not configured.", {
            code: "CONFIG_ERROR",
        });
    }

    const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
    const endpoint = String(path || "").replace(/^\/+/, "");
    return base + endpoint;
};

const parseResponse = async (response) => {
    const contentType = response.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
        return response.json();
    }

    const text = await response.text();
    if (!text) return {};

    // If the server / Nginx returned raw HTML (e.g. 502 Bad Gateway, 504 Gateway Timeout, 404 Nginx)
    if (text.includes("<html") || text.includes("<!DOCTYPE") || text.includes("<head>")) {
        if (text.includes("502 Bad Gateway")) {
            return { message: "502 Bad Gateway: Server is temporarily reloading/unavailable." };
        }
        if (text.includes("504 Gateway Time-out") || text.includes("504 Gateway Timeout")) {
            return { message: "504 Gateway Timeout: Server took too long to respond." };
        }
        if (text.includes("503 Service Temporarily Unavailable") || text.includes("503 Service Unavailable")) {
            return { message: "503 Service Unavailable: Server is starting up." };
        }
        return { message: `Server HTTP ${response.status}: ${response.statusText || 'Error'}` };
    }

    return { message: text };
};

const getResponseMessage = (data, fallback) => {
    if (typeof data?.message === "string" && data.message.trim()) return data.message;
    if (typeof data?.error === "string" && data.error.trim()) return data.error;
    return fallback;
};

const safeFetch = async (url, options) => {
    try {
        return await fetch(url, options);
    } catch (error) {
        throw createApiError("Server is unavailable", {
            code: "NETWORK_ERROR",
            payload: { originalMessage: error.message },
        });
    }
};

export const refreshAccessToken = async () => {
    if (refreshPromise) return refreshPromise;

    refreshPromise = (async () => {
        try {
            const refreshRes = await safeFetch(joinUrl(BASE_URL, "refresh"), {
                method: "POST",
                credentials: "include",
            });

            if (!refreshRes.ok) {
                let refreshData = {};

                try {
                    refreshData = await parseResponse(refreshRes);
                } catch {
                    refreshData = {};
                }

                throw createApiError(getResponseMessage(refreshData, "Session expired. Please log in again."), {
                    status: refreshRes.status,
                    payload: refreshData,
                    code: "AUTH_EXPIRED",
                });
            }

            const refreshData = await parseResponse(refreshRes);
            const newToken = refreshData.accessToken;

            if (!newToken) {
                throw createApiError("Session refresh failed. Please log in again.", {
                    status: refreshRes.status,
                    payload: refreshData,
                    code: "AUTH_EXPIRED",
                });
            }

            localStorage.setItem("token", newToken);
            return newToken;
        } catch (err) {
            if (err?.status === 401 || err?.status === 403 || err?.code === "AUTH_EXPIRED") {
                localStorage.removeItem("token");
            }
            throw err;
        } finally {
            refreshPromise = null;
        }
    })();

    return refreshPromise;
};

export const getValidAccessToken = async () => {
    let token = localStorage.getItem("token");
    if (token && isTokenExpired(token)) {
        token = await refreshAccessToken();
    }
    return token;
};

export const apiClient = async ({
    url,
    method = "GET",
    body = null,
    data = null,
}) => {
    let token = localStorage.getItem("token");
    const endpoint = String(url || "").replace(/^\/+/, "");
    const authEndpoints = [
        "login",
        "signup",
        "checkmail",
        "setpassword",
        "refresh",
        "logout",
        "auth/google",
        "verify-otp",
        "reset-password-otp",
        "resend-otp",
    ];
    const isAuthRequest = authEndpoints.includes(endpoint);
    const payload = body !== null ? body : data;

    // Proactively refresh before sending request if JWT is already expired (avoids 401 roundtrips)
    if (token && !isAuthRequest && isTokenExpired(token)) {
        token = await refreshAccessToken();
    }

    const makeRequest = (authToken) =>
        safeFetch(joinUrl(BASE_URL, endpoint), {
            method,
            credentials: "include",
            headers: {
                "Content-Type": "application/json",
                Authorization: authToken ? `Bearer ${authToken}` : "",
            },
            body: payload ? JSON.stringify(payload) : null,
        });

    let response = await makeRequest(token);

    // Fallback reactive refresh if server still rejects with 401 (e.g. clock skew or revoked token)
    if (response.status === 401 && token && !isAuthRequest) {
        token = await refreshAccessToken();
        response = await makeRequest(token);
    }

    let resData = {};

    try {
        resData = await parseResponse(response);
    } catch (error) {
        throw createApiError("Server returned an invalid response. Please try again.", {
            status: response.status,
            code: "INVALID_RESPONSE",
        });
    }

    if (!response.ok) {
        const message = getResponseMessage(resData, "Request failed. Please try again.");
        const isInvalidToken = response.status === 403 && message.toLowerCase().includes("invalid token");
        const isAuthFailure = response.status === 401 || isInvalidToken;

        throw createApiError(message, {
            status: response.status,
            payload: resData,
            code: isAuthFailure && !isAuthRequest ? "AUTH_EXPIRED" : "HTTP_ERROR",
        });
    }

    return resData;
};
