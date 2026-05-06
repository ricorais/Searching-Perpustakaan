"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import "./login.css";

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsLoading(true);
    
    setTimeout(() => {
      alert("Login sistem dalam pengembangan. Silakan hubungi Administrator.");
      setIsLoading(false);
    }, 1500);
  };

  return (
    <div className="login-page-wrapper">
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <Image src="/images/umpo_logo.png" alt="Logo UMPO" width={100} height={100} className="login-logo" />
            <h1>Selamat Datang</h1>
            <p>Silakan masuk ke akun administrator Anda</p>
          </div>

          <form id="loginForm" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="username">Username / Email</label>
              <div className="input-wrapper">
                <i className="ri-user-line"></i>
                <input type="text" id="username" placeholder="Masukkan username atau email" required autoComplete="username" />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password">Kata Sandi</label>
              <div className="input-wrapper">
                <i className="ri-lock-line"></i>
                <input type="password" id="password" placeholder="Masukkan kata sandi" required autoComplete="current-password" />
              </div>
            </div>

            <div className="form-options">
              <label className="remember-me">
                <input type="checkbox" id="remember" /> Ingat saya
              </label>
              <Link href="/forgot-password" title="Lupa Kata Sandi?" className="forgot-password">Lupa Kata Sandi?</Link>
            </div>

            <button type="submit" className="login-btn" disabled={isLoading}>
              {isLoading ? (
                <>
                  <i className="ri-loader-4-line ri-spin"></i> Memproses...
                </>
              ) : (
                <>
                  <span>Masuk ke Dashboard</span>
                  <i className="ri-arrow-right-line"></i>
                </>
              )}
            </button>
          </form>

          <div className="back-to-home">
            <Link href="/">
              <i className="ri-home-4-line"></i>
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
