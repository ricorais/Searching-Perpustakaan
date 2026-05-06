"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import "../login/login.css";

export default function ForgotPasswordPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsLoading(true);
    
    setTimeout(() => {
      setIsLoading(false);
      setIsSuccess(true);
    }, 1500);
  };

  return (
    <div className="login-page-wrapper">
      <div className="login-container">
        <div className="login-card">
          {!isSuccess ? (
            <div id="forgotFormState">
              <div className="login-header">
                <Image src="/images/umpo_logo.png" alt="Logo UMPO" width={70} height={70} className="login-logo" />
                <h1>Lupa Kata Sandi?</h1>
                <p>Masukkan email Anda untuk menerima instruksi pemulihan kata sandi.</p>
              </div>

              <form id="forgotForm" onSubmit={handleSubmit}>
                <div className="form-group">
                  <label htmlFor="email">Alamat Email</label>
                  <div className="input-wrapper">
                    <i className="ri-mail-line"></i>
                    <input type="email" id="email" placeholder="nama@email.com" required autoComplete="email" />
                  </div>
                </div>

                <button type="submit" className="login-btn" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <i className="ri-loader-4-line ri-spin"></i> Mengirim...
                    </>
                  ) : (
                    <>
                      <span>Kirim Link Pemulihan</span>
                      <i className="ri-send-plane-fill"></i>
                    </>
                  )}
                </button>
              </form>

              <div className="back-to-home">
                <Link href="/login">
                  <i className="ri-arrow-left-line"></i>
                  Kembali ke Login
                </Link>
              </div>
            </div>
          ) : (
            <div id="successState" className="text-center animate-fadeIn">
              <i className="ri-checkbox-circle-fill text-green-500 text-6xl mb-6 block"></i>
              <h2 className="text-2xl font-bold mb-2">Email Terkirim!</h2>
              <p className="text-gray-500 mb-8">
                Kami telah mengirimkan instruksi pemulihan kata sandi ke email Anda. Silakan periksa kotak masuk atau folder spam.
              </p>
              <div className="back-to-home">
                <Link href="/login" className="login-btn no-underline text-white flex items-center justify-center">
                  <span>Kembali ke Login</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
      <style jsx>{`
        .animate-fadeIn {
          animation: fadeIn 0.5s ease-out;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .text-center { text-align: center; }
        .text-6xl { font-size: 4rem; }
        .mb-6 { margin-bottom: 1.5rem; }
        .mb-8 { margin-bottom: 2rem; }
        .text-green-500 { color: #22c55e; }
        .text-gray-500 { color: #64748b; }
        .text-2xl { font-size: 1.5rem; }
      `}</style>
    </div>
  );
}
