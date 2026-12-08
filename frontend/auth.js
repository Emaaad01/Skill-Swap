
import { api } from "./js/api.js";
import { getLanguage, saveLanguage } from "./js/session.js";

// Elements
const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");
const languageSelect = document.getElementById("languageSelect");

const showSignup = document.getElementById("showSignup");
const showLogin = document.getElementById("showLogin");

const translations = {
  en: {
    loginTitle: "Welcome Back",
    loginSubtitle: "Sign in to continue your skill exchange journey.",
    signupTitle: "Create Account",
    signupSubtitle: "Join our community and start exchanging skills.",
    email: "Email Address",
    password: "Password",
    fullName: "Full Name",
    confirmPassword: "Confirm Password",
    remember: "Remember me",
    terms: "I agree to the Terms and Conditions",
    loginButton: "Sign In",
    signupButton: "Create Account",
    noAccount: "Don't have an account?",
    haveAccount: "Already have an account?",
    createAccount: "Create Account",
    signIn: "Sign In",
    loginSuccess: "Login successful!",
    signupSuccess: "Account created successfully!",
    passwordMismatch: "Passwords do not match.",
    requiredTerms: "Please accept the Terms and Conditions.",
    serverError: "Something went wrong. Please try again.",
    weak: "Weak",
    medium: "Medium",
    strong: "Strong"
  },
  ar: {
    loginTitle: "مرحباً بعودتك",
    loginSubtitle: "سجّلي الدخول لمتابعة رحلة تبادل المهارات.",
    signupTitle: "إنشاء حساب",
    signupSubtitle: "انضمي إلى مجتمعنا وابدئي بتبادل المهارات.",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    fullName: "الاسم الكامل",
    confirmPassword: "تأكيد كلمة المرور",
    remember: "تذكرني",
    terms: "أوافق على الشروط والأحكام",
    loginButton: "تسجيل الدخول",
    signupButton: "إنشاء حساب",
    noAccount: "ليس لديك حساب؟",
    haveAccount: "لديك حساب بالفعل؟",
    createAccount: "إنشاء حساب",
    signIn: "تسجيل الدخول",
    loginSuccess: "تم تسجيل الدخول بنجاح!",
    signupSuccess: "تم إنشاء الحساب بنجاح!",
    passwordMismatch: "كلمتا المرور غير متطابقتين.",
    requiredTerms: "يرجى الموافقة على الشروط والأحكام.",
    serverError: "حدث خطأ. يرجى المحاولة مرة أخرى.",
    weak: "ضعيفة",
    medium: "متوسطة",
    strong: "قوية"
  }
};

let currentLanguage = getLanguage();

// After login, go back to the page that sent us here (?next=requests.html),
// but only to a page of this site, never to another website.
function nextPage() {
  const next = new URLSearchParams(location.search).get("next") || "";
  return /^[a-z-]+\.html(\?[\w=&%-]*)?$/i.test(next) ? next : "dashboard.html";
}

// "name: Must be 2–80 characters" lines from a 422 response, or the plain message.
function errorText(error, fallback) {
  if (error.status === 429) {
    return currentLanguage === "ar"
      ? "محاولات كثيرة، حاول لاحقاً."
      : "Too many attempts, try again later.";
  }

  if (error.details?.length) {
    return error.details.map(detail => detail.message).join(" • ");
  }

  return error.message || fallback;
}

function switchForm(show) {
  loginForm.classList.toggle("hidden", show !== "login");
  signupForm.classList.toggle("hidden", show !== "signup");
}

showSignup?.addEventListener("click", () => switchForm("signup"));
showLogin?.addEventListener("click", () => switchForm("login"));

// Update text inside the question at the bottom of each form
function updateSwitchText(form, text) {
  const textNode = [...form.querySelector(".switch-form").childNodes]
    .find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());

  if (textNode) textNode.textContent = ` ${text} `;
}

function setLanguage(language) {
  currentLanguage = language;
  saveLanguage(language);
  if (languageSelect) languageSelect.value = language;
  const t = translations[language];

  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";

  // Form headings
  loginForm.querySelector(".form-heading h2").textContent = t.loginTitle;
  loginForm.querySelector(".form-heading p").textContent = t.loginSubtitle;

  signupForm.querySelector(".form-heading h2").textContent = t.signupTitle;
  signupForm.querySelector(".form-heading p").textContent = t.signupSubtitle;

  // Labels
  const labelTexts = {
    loginEmail: t.email,
    signupEmail: t.email,
    loginPassword: t.password,
    signupPassword: t.password,
    fullName: t.fullName,
    confirmPassword: t.confirmPassword
  };

  Object.entries(labelTexts).forEach(([id, text]) => {
    const label = document.querySelector(`label[for="${id}"]`);
    if (label) label.textContent = text;
  });

  // Checkboxes
  const rememberLabel = loginForm.querySelector(".remember-me label");
  if (rememberLabel) rememberLabel.textContent = t.remember;

  const termsLabel = signupForm.querySelector('label[for="agreeTerms"]');
  if (termsLabel) termsLabel.textContent = t.terms;

  // Buttons
  loginForm.querySelector(".submit-button").textContent = t.loginButton;
  signupForm.querySelector(".submit-button").textContent = t.signupButton;

  // Form switching text
  updateSwitchText(loginForm, t.noAccount);
  updateSwitchText(signupForm, t.haveAccount);

  showSignup.textContent = t.createAccount;
  showLogin.textContent = t.signIn;

  updatePasswordStrength();
}

languageSelect?.addEventListener("change", event => {
  setLanguage(event.target.value);
});

// Show / hide password
document.querySelectorAll(".toggle-password").forEach(button => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.target);
    if (!input) return;

    input.type = input.type === "password" ? "text" : "password";
  });
});

// Password strength
const signupPassword = document.getElementById("signupPassword");
const strengthBar = document.getElementById("strengthBar");
const strengthText = document.getElementById("strengthText");

function updatePasswordStrength() {
  if (!signupPassword || !strengthBar || !strengthText) return;

  const password = signupPassword.value;
  let score = 0;

  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const levels = [
    { width: "0%", text: "" },
    { width: "25%", text: translations[currentLanguage].weak },
    { width: "50%", text: translations[currentLanguage].weak },
    { width: "75%", text: translations[currentLanguage].medium },
    { width: "90%", text: translations[currentLanguage].strong },
    { width: "100%", text: translations[currentLanguage].strong }
  ];

  strengthBar.style.width = levels[score].width;
  strengthText.textContent = levels[score].text;
}

signupPassword?.addEventListener("input", updatePasswordStrength);

// Display messages
function showMessage(form, message, isError = false) {
  const messageElement = form.querySelector(
    "#loginMessage, #signupMessage"
  );

  if (!messageElement) return;

  messageElement.textContent = message;
  messageElement.style.color = isError ? "#d93025" : "#16845b";
}

// Login
loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  const button = loginForm.querySelector(".submit-button");
  const t = translations[currentLanguage];

  button.disabled = true;
  showMessage(loginForm, "");

  try {
    await api("/auth/login", {
      method: "POST",
      body: { email, password }
    });

    showMessage(loginForm, t.loginSuccess);
    window.location.href = nextPage();

  } catch (error) {
    showMessage(
      loginForm,
      errorText(error, t.serverError),
      true
    );
  } finally {
    button.disabled = false;
  }
});

// Signup
signupForm.addEventListener("submit", async event => {
  event.preventDefault();

  const name = document.getElementById("fullName").value.trim();
  const email = document.getElementById("signupEmail").value.trim();
  const password = signupPassword.value;
  const confirmPassword = document.getElementById("confirmPassword").value;
  const agreeTerms = document.getElementById("agreeTerms").checked;

  const button = signupForm.querySelector(".submit-button");
  const t = translations[currentLanguage];

  if (password !== confirmPassword) {
    showMessage(signupForm, t.passwordMismatch, true);
    return;
  }

  if (!agreeTerms) {
    showMessage(signupForm, t.requiredTerms, true);
    return;
  }

  button.disabled = true;
  showMessage(signupForm, "");

  try {
    await api("/auth/register", {
      method: "POST",
      body: { name, email, password }
    });

    showMessage(signupForm, t.signupSuccess);
    window.location.href = nextPage();

  } catch (error) {
    showMessage(
      signupForm,
      errorText(error, t.serverError),
      true
    );
  } finally {
    button.disabled = false;
  }
});

// Initial language
setLanguage(currentLanguage);

// Links like "Create account" can open the sign-up form directly: auth.html?mode=signup
if (new URLSearchParams(location.search).get("mode") === "signup") {
  switchForm("signup");
}  
