// Tiện ích chung: lấy phần tử theo selector CSS
function $(selector) {
  return document.querySelector(selector);
}

async function login() {
  const username = $("#name")?.value.trim();
  const password = $("#password")?.value;
  const message = $("#message");
  const button = $("#loginForm .submit-btn");

  message.textContent = "Đang kiểm tra...";
  message.className = "message";
  button.disabled = true;

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const data = await readJsonResponse(response);

    if (!response.ok) throw new Error(data.message || "Đăng nhập thất bại.");

    message.textContent = data.message;
    message.className = "message success";
    // Lưu tên đăng nhập và chuyển sang trang chính
    localStorage.setItem("wasteless_user", data.username);
    setTimeout(() => { window.location.href = "main/maintanon.html"; }, 600);
  } catch (error) {
    message.textContent = error.message;
    message.className = "message error";
  } finally {
    button.disabled = false;
  }
}

async function register() {
  const username = $("#username")?.value.trim();
  const email = $("#email")?.value.trim();
  const confirmEmail = $("#email_confirm")?.value.trim();
  const password = $("#password")?.value;
  const confirmPassword = $("#password_confirm")?.value;
  const message = $("#message");
  const button = $("#registerForm .submit-btn");

  if (email !== confirmEmail) {
    message.textContent = "Hai email chưa giống nhau, bạn kiểm tra lại nhé!";
    message.className = "message error";
    return;
  }

  if (password !== confirmPassword) {
    message.textContent = "Hai mật khẩu chưa khớp, thử lại nha!";
    message.className = "message error";
    return;
  }

  message.textContent = "Đang tạo tài khoản...";
  message.className = "message";
  button.disabled = true;

  try {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const data = await readJsonResponse(response);

    if (!response.ok) throw new Error(data.message || "Đăng ký thất bại.");

    message.textContent = "Đăng ký xong! Ghé đăng nhập để vào bản đồ nhé.";
    message.className = "message success";
  } catch (error) {
    message.textContent = error.message;
    message.className = "message error";
  } finally {
    button.disabled = false;
  }
}

async function readJsonResponse(response) {
  const text = await response.text();

  if (!text) {
    throw new Error("Máy chủ chưa trả dữ liệu. Hãy chạy lại bằng Express.");
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      response.status === 404
        ? "Không tìm thấy API. Hãy mở trang bằng server Express."
        : "Máy chủ không trả dữ liệu hợp lệ."
    );
  }
}

