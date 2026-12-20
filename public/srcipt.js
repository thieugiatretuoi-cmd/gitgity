async function login() {
  const username = document.querySelector("#name")?.value.trim();
  const password = document.querySelector("#password")?.value;
  const message = document.querySelector("#message");
  const button = document.querySelector("#loginForm .submit-btn");

  message.textContent = "Đang kiểm tra túi đồ ăn...";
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
  } catch (error) {
    message.textContent = error.message;
    message.className = "message error";
  } finally {
    button.disabled = false;
  }
}

async function register() {
  const username = document.querySelector("#username")?.value.trim();
  const email = document.querySelector("#email")?.value.trim();
  const confirmEmail = document.querySelector("#email_confirm")?.value.trim();
  const password = document.querySelector("#password")?.value;
  const confirmPassword = document.querySelector("#password_confirm")?.value;
  const message = document.querySelector("#message");
  const button = document.querySelector("#registerForm .submit-btn");

  if (email !== confirmEmail) {
    message.textContent = "Hai email lệch nhau như bún bò và bánh mì.";
    message.className = "message error";
    return;
  }

  if (password !== confirmPassword) {
    message.textContent = "Hai mật khẩu không khớp. Tỉnh táo lên nha!";
    message.className = "message error";
    return;
  }

  message.textContent = "Đang mở hẻm đăng ký...";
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

    message.textContent = "Đăng ký xong! Giờ thì ghé thăm bản đồ nhé.";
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