import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ResetPassword from "./ResetPassword";
import { apiForgotPassword, apiPasswordResetConfig, apiResetPassword } from "../api";

const mockNavigate = jest.fn();
const mockLogout = jest.fn();
jest.mock("./AuthContext", () => ({ useAuth: () => ({ logout: mockLogout }) }));

jest.mock("react-router-dom", () => ({
  useLocation: () => ({ search: "" }),
  useNavigate: () => mockNavigate,
}), { virtual: true });

jest.mock("../api", () => ({
  apiForgotPassword: jest.fn(),
  apiPasswordResetConfig: jest.fn(),
  apiResetPassword: jest.fn(),
}));

afterEach(() => { delete window.turnstile; jest.clearAllMocks(); });

test("the reset form waits for CAPTCHA and shows a verification failure", async () => {
  let verify;
  window.turnstile = {
    render: jest.fn((_element, options) => { verify = options.callback; return "widget-1"; }),
    remove: jest.fn(),
  };
  apiPasswordResetConfig.mockResolvedValue({ captcha_required: true, site_key: "public-test-key" });
  apiForgotPassword.mockRejectedValue({ status: 400, message: "Captcha invalid" });

  render(<ResetPassword />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
  const send = screen.getByRole("button", { name: "Send reset code" });
  await screen.findByLabelText("Human verification");
  expect(send).toBeDisabled();
  act(() => verify("captcha-token"));
  expect(send).toBeEnabled();

  fireEvent.click(send);
  await waitFor(() => expect(apiForgotPassword).toHaveBeenCalledWith("test@example.com", "captcha-token"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Verification failed or expired");
  expect(screen.queryByText(/check your inbox for a reset code/i)).not.toBeInTheDocument();
});


test("entering a code keeps credentials out of navigation", async () => {
  apiPasswordResetConfig.mockResolvedValue({ captcha_required: false });
  render(<ResetPassword />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
  await waitFor(() => expect(screen.getByText("Send reset code")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Reset code"), { target: { value: "012345" } });
  fireEvent.click(screen.getByText("Use code"));
  expect(screen.getByText("Set a new password")).toBeInTheDocument();
  expect(screen.getByLabelText("Email")).toHaveValue("test@example.com");
  expect(mockNavigate).not.toHaveBeenCalled();
  apiResetPassword.mockResolvedValueOnce(null);
  for (const placeholder of ["At least 8 characters", "Repeat your password"]) {
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: "replacement123" } });
  }
  fireEvent.click(screen.getByText("Update password"));
  await waitFor(() => expect(mockLogout).toHaveBeenCalledTimes(1));
});
