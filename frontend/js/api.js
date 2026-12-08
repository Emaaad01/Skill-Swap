
import { toArabic } from "./errors-ar.js";

// The API answers in English; on an Arabic page show its messages in Arabic.
// (The language is read straight from localStorage, where js/session.js saves it.)
const isArabic = () => localStorage.getItem("skillSwapLanguage") === "ar";
const translate = (message) => (isArabic() ? toArabic(message) : message);

export class ApiError extends Error {
  constructor(status, error) {
    super(translate(error?.message || "Something went wrong"));

    this.status = status;
    this.code = error?.code;
    this.details = (error?.details || []).map((detail) => ({
      ...detail,
      message: translate(detail.message)
    }));
  }
}

/** For Socket.IO acknowledgements ({ error: { message } }), which don't go through api(). */
export function errorMessage(error) {
  return translate(error?.message || "Something went wrong");
}

// Temporary mock mode.
// We will prepare mock responses later.
export const USE_MOCK = false;

export async function api(path, {
  method = "GET",
  body,
  formData
} = {}) {
  const options = {
    method,
    headers: body
      ? { "Content-Type": "application/json" }
      : undefined,
    body: formData || (body ? JSON.stringify(body) : undefined)
  };

  let response;

  try {
    response = await fetch(`/api${path}`, options);
  } catch (error) {
    throw new ApiError(503, {
      code: "SERVER_UNAVAILABLE",
      message: "Unable to connect to the server"
    });
  }

  if (response.status === 204) {
    return null;
  }

  const json = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(response.status, json.error);
  }

  return json;
}
