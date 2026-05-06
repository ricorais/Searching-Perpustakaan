"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import mqtt from "mqtt";

export default function Home() {
  // State
  const [activeTab, setActiveTab] = useState("homeSection");
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [sortOrder, setSortOrder] = useState("relevance");
  const [history, setHistory] = useState([]);
  const [showBackToTop, setShowBackToTop] = useState(false);
  
  // Real-time stats state
  const [onlineCount, setOnlineCount] = useState(0);
  const [userLocation, setUserLocation] = useState("Mendeteksi...");
  const [activeCities, setActiveCities] = useState([]);
  const [activeUsers, setActiveUsers] = useState({});

  // Refs
  const searchInputRef = useRef(null);

  // Initialize
  useEffect(() => {
    // Load history
    const savedHistory = JSON.parse(localStorage.getItem("searchHistory") || "[]");
    setHistory(savedHistory);

    // Scroll listener
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 400);
    };
    window.addEventListener("scroll", handleScroll);

    // MQTT & Location
    initStats();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // MQTT logic
  const initStats = async () => {
    let myIP = "0.0.0.0";
    let myCity = "Indonesia";
    const visitorId = Math.random().toString(36).substring(7);

    try {
      const res = await fetch("https://ipapi.co/json/");
      const data = await res.json();
      myCity = data.city || "Indonesia";
      myIP = data.ip || "0.0.0.0";
      setUserLocation(myCity);
    } catch (e) {
      setUserLocation("Indonesia");
    }

    const client = mqtt.connect("wss://broker.emqx.io:8084/mqtt");
    const topic = "umpo/perpustakaan/presence/v2";

    client.on("connect", () => {
      client.subscribe(topic);
      const sendPresence = () => {
        const userId = myIP !== "0.0.0.0" ? myIP : visitorId;
        const maskedIP = myIP.split(".").map((p, i) => (i > 1 ? "xxx" : p)).join(".");
        client.publish(topic, JSON.stringify({ id: userId, city: myCity, ip: maskedIP, timestamp: Date.now() }));
      };
      setInterval(sendPresence, 10000);
      sendPresence();
    });

    client.on("message", (t, m) => {
      try {
        const d = JSON.parse(m.toString());
        if (d.id) {
          setActiveUsers((prev) => {
            const next = { ...prev };
            next[d.id] = { city: d.city, lastSeen: Date.now() };
            return next;
          });
        }
      } catch (err) {}
    });
  };

  // Update active users UI
  useEffect(() => {
    const updateUI = () => {
      const now = Date.now();
      setActiveUsers((prev) => {
        const next = { ...prev };
        let changed = false;
        Object.keys(next).forEach((id) => {
          if (now - next[id].lastSeen > 30000) {
            delete next[id];
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    };

    const interval = setInterval(updateUI, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const users = Object.values(activeUsers);
    setOnlineCount(users.length);
    const uniqueCities = [...new Set(users.map((u) => u.city))];
    setActiveCities(uniqueCities);
  }, [activeUsers]);

  // Search Logic
  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    const q = searchInputRef.current.value.trim();
    if (!q) return;

    setQuery(q);
    setActiveTab("resultsSection");
    saveToHistory(q);
    setSearchResults([]);
    setIsLoading(true);

    const sourceFilter = document.getElementById("sourceFilter").value;
    let tasks = [];
    if (sourceFilter === "all") {
      tasks = [
        { id: "buku", type: "google" },
        { id: "springer", type: "crossref" },
        { id: "emerald", type: "crossref" },
        { id: "scopus", type: "crossref" },
        { id: "umpo_jurnal", type: "crossref" }, // Pencarian Khusus UMPO
        { id: "repository", type: "crossref" },
        { id: "opac", type: "openlibrary" },
      ];
    } else if (sourceFilter === "jurnal") {
      tasks = [{ id: "umpo_jurnal", type: "crossref" }];
    } else if (sourceFilter === "repository") {
      tasks = [{ id: "umpo_repo", type: "crossref" }];
    } else if (sourceFilter === "opac") {
      tasks = [{ id: "umpo_opac", type: "local" }];
    } else if (["springer", "emerald", "scopus"].includes(sourceFilter)) {
      tasks = [{ id: sourceFilter, type: "crossref" }];
    } else if (sourceFilter === "buku") {
      tasks = [{ id: "buku", type: "google" }];
    }

    const displayedKeys = new Set();

    const promises = tasks.map(async (task) => {
      try {
        let results = await fetchFromType(task.type, task.id, q);
        results = results.filter((item) => {
          const key = `${item.title.toLowerCase()}|${item.author.toLowerCase()}`;
          if (displayedKeys.has(key)) return false;
          displayedKeys.add(key);
          return true;
        });

        if (results.length > 0) {
          setSearchResults((prev) => [...prev, ...results]);
          setIsLoading(false);
        }
      } catch (err) {
        console.error("Search error:", err);
      }
    });

    await Promise.all(promises);
    setIsLoading(false);
  };

  const fetchFromType = async (type, sourceId, q) => {
    try {
      let url = "";
      if (type === "google") {
        url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=15`;
        const res = await fetch(url);
        const data = await res.json();
        return (data.items || []).map((item) => ({
          title: item.volumeInfo.title,
          author: (item.volumeInfo.authors || []).join(", "),
          year: item.volumeInfo.publishedDate ? item.volumeInfo.publishedDate.substring(0, 4) : "-",
          source: "Buku",
          link: item.volumeInfo.infoLink,
          desc: item.volumeInfo.description || "Tidak ada deskripsi.",
          cover: item.volumeInfo.imageLinks ? item.volumeInfo.imageLinks.thumbnail : null,
        }));
      } else if (type === "crossref") {
        let crossrefQuery = q;
        let publisherParam = "";
        if (sourceId === "springer") publisherParam = "&query.publisher-name=Springer";
        else if (sourceId === "emerald") publisherParam = "&query.publisher-name=Emerald";
        else if (sourceId === "scopus") publisherParam = "&query.publisher-name=Elsevier";
        else if (sourceId === "umpo_jurnal") publisherParam = "&query.publisher-name=Universitas+Muhammadiyah+Ponorogo";
        else if (sourceId === "umpo_repo" || sourceId === "repository") {
          crossrefQuery += " Universitas Muhammadiyah Ponorogo repository";
          publisherParam = "&query.publisher-name=Universitas+Muhammadiyah+Ponorogo";
        }

        url = `https://api.crossref.org/works?query=${encodeURIComponent(crossrefQuery)}${publisherParam}&rows=25`;
        const res = await fetch(url);
        const data = await res.json();
        let results = (data.message.items || []).map((item) => {
          let sourceName = "Jurnal";
          const publisher = (item.publisher || "").toLowerCase();
          if (publisher.includes("springer")) sourceName = "Springer";
          else if (publisher.includes("emerald")) sourceName = "Emerald";
          else if (publisher.includes("elsevier") || publisher.includes("scopus") || publisher.includes("science direct")) sourceName = "Scopus";
          else if (publisher.includes("muhammadiyah ponorogo") || sourceId === "umpo_jurnal" || sourceId === "umpo_repo") sourceName = "UMPO Digital";
          else if (sourceId === "repository") sourceName = "Repository";

          // Bersihkan judul dari tag HTML
          const rawTitle = item.title ? item.title[0] : "Tanpa Judul";
          const cleanTitle = rawTitle.replace(/<\/?[^>]+(>|$)/g, "");
          const journalTitle = item["container-title"] ? item["container-title"][0] : "";

          return {
            title: cleanTitle,
            author: (item.author || []).map((a) => a.family).join(", ") || "Anonim",
            year: item.created ? item.created["date-parts"][0][0] : "-",
            source: sourceName,
            link: item.URL || "#",
            desc: journalTitle || item.type || "Academic Resource",
            journalTitle: journalTitle,
            cover: null,
            issn: item.ISSN ? item.ISSN[0] : null,
          };
        });
        
        if (["springer", "emerald", "scopus"].includes(sourceId)) {
          results = results.filter((r) => r.source.toLowerCase() === sourceId);
        } else if (sourceId === "umpo_jurnal" || sourceId === "umpo_repo") {
          results = results.map(r => ({ ...r, source: sourceId === "umpo_jurnal" ? "OJS UMPO" : "Repository UMPO" }));
        }

        return results;
      } else if (type === "local") {
        if (sourceId === "umpo_opac") {
          return [{
            title: `Cari "${q}" di Katalog OPAC UMPO`,
            author: "Perpustakaan UMPO",
            year: "Real-time",
            source: "OPAC UMPO",
            link: `https://library.umpo.ac.id/index.php?keywords=${encodeURIComponent(q)}`,
            desc: "Klik untuk mencari langsung di sistem SLiMS Perpustakaan Universitas Muhammadiyah Ponorogo.",
            cover: null,
          }];
        }
      } else if (type === "openlibrary") {
        url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=15`;
        const res = await fetch(url);
        const data = await res.json();
        return (data.docs || []).map((item) => ({
          title: item.title,
          author: (item.author_name || []).join(", "),
          year: item.first_publish_year || "-",
          source: "OPAC",
          link: `https://openlibrary.org${item.key}`,
          desc: "Koleksi Katalog Perpustakaan",
          cover: item.cover_i ? `https://covers.openlibrary.org/b/id/${item.cover_i}-M.jpg` : null,
        }));
      }
      return [];
    } catch (e) {
      return [];
    }
  };

  const saveToHistory = (q) => {
    let h = JSON.parse(localStorage.getItem("searchHistory") || "[]");
    h = h.filter((item) => item.toLowerCase() !== q.toLowerCase());
    h.unshift(q);
    if (h.length > 8) h.pop();
    localStorage.setItem("searchHistory", JSON.stringify(h));
    setHistory(h);
  };

  const removeFromHistory = (index) => {
    const h = [...history];
    h.splice(index, 1);
    localStorage.setItem("searchHistory", JSON.stringify(h));
    setHistory(h);
  };

  const clearAllHistory = () => {
    if (confirm("Apakah Anda yakin ingin menghapus seluruh riwayat pencarian?")) {
      localStorage.removeItem("searchHistory");
      setHistory([]);
    }
  };

  const handleSort = (order) => {
    setSortOrder(order);
    let sorted = [...searchResults];
    if (order === "newest") {
      sorted.sort((a, b) => (parseInt(b.year) || 0) - (parseInt(a.year) || 0));
    } else if (order === "oldest") {
      sorted.sort((a, b) => (parseInt(a.year) || 9999) - (parseInt(b.year) || 9999));
    }
    setSearchResults(sorted);
  };

  return (
    <>
      <header className="navbar">
        <div className="nav-container">
          <div className="nav-logo">
            <Image src="/images/umpo_logo.png" alt="Logo UMPO" width={55} height={55} />
            <div className="logo-text">
              <h1>Katalog Terpadu</h1>
              <span>Perpustakaan</span>
            </div>
          </div>
          <nav className="nav-links">
            <a href="#" className="active">Beranda</a>
            <a href="#search">Pencarian Terpadu</a>
            <a href="https://journal.umpo.ac.id/" target="_blank">OJS Jurnal</a>
            <a href="https://library.umpo.ac.id/" target="_blank">OPAC SLIMS</a>
            <a href="http://eprints.umpo.ac.id/" target="_blank">EPrints Repository</a>
          </nav>
          <div className="nav-admin">
            <Link href="/login" className="admin-btn">
              <i className="ri-user-3-line"></i> Login
            </Link>
          </div>
        </div>
      </header>

      <section className="hero-blue">
        <div className="hero-content">
          <h2>Satu Pintu untuk Semua Katalog Perpustakaan</h2>
          <p>Akses OJS • OPAC SLIMS • EPrints Repository dalam satu tampilan modern</p>
          
          <div className="main-search-wrapper">
            <form onSubmit={handleSearch} className="hero-search-form">
              <div className="search-box" style={{ backgroundColor: "#ffffff" }}>
                <i className="ri-search-line"></i>
                <input 
                  type="text" 
                  ref={searchInputRef}
                  placeholder="Cari buku, jurnal, tesis, artikel..." 
                  required 
                  autoComplete="off" 
                />
                <div className="search-divider"></div>
                <select id="sourceFilter">
                  <option value="all">Semua Katalog</option>
                  <option value="jurnal">OJS Jurnal</option>
                  <option value="opac">OPAC SLIMS</option>
                  <option value="repository">EPrints Repository</option>
                  <option value="springer">Springer Nature</option>
                  <option value="emerald">Emerald Insight</option>
                  <option value="scopus">Elsevier Scopus</option>
                </select>
                <button type="submit" className="hero-search-btn">
                  <i className="ri-search-line"></i> Cari
                </button>
              </div>
            </form>
            <div className="search-info">
              <i className="ri-information-line"></i> Pencarian terintegrasi di 3 sistem: OJS • SLIMS • EPrints
            </div>
          </div>
        </div>
      </section>

      <div className="tabs-container">
        <div className="tabs-wrapper">
          <button 
            className={`tab-item ${activeTab === "homeSection" ? "active" : ""}`}
            onClick={() => setActiveTab("homeSection")}
          >
            <i className="ri-home-fill"></i> Beranda
          </button>
          <button 
            className={`tab-item ${activeTab === "resultsSection" ? "active" : ""}`}
            onClick={() => setActiveTab("resultsSection")}
          >
            <i className="ri-search-eye-line"></i> Hasil Pencarian Terpadu
          </button>
          <button 
            className={`tab-item ${activeTab === "statsSection" ? "active" : ""}`}
            onClick={() => setActiveTab("statsSection")}
          >
            <i className="ri-bar-chart-box-line"></i> Statistik Katalog
          </button>
        </div>
      </div>

      <main className="main-container">
        {activeTab === "homeSection" && (
          <section id="homeSection" className="tab-content active">
            <h2 className="content-title">Sistem Katalog yang Tersedia</h2>
            <div className="systems-grid">
              <SystemCard 
                title="OJS UMPO"
                subtitle="Jurnal & Artikel Ilmiah"
                icon="ri-article-line"
                color="orange"
                desc="Jelajahi ribuan artikel ilmiah, jurnal nasional dan internasional yang diterbitkan oleh civitas akademika UMPO."
                link="https://journal.umpo.ac.id/"
              />
              <SystemCard 
                title="OPAC SLIMS UMPO"
                subtitle="Katalog Buku & Koleksi Fisik"
                icon="ri-book-mark-line"
                color="blue"
                desc="Cari buku cetak, e-book, dan koleksi lainnya yang tersedia di Perpustakaan Pusat UMPO."
                link="https://library.umpo.ac.id/"
              />
              <SystemCard 
                title="EPrints UMPO"
                subtitle="Tesis, Skripsi, & Riset"
                icon="ri-database-2-line"
                color="green"
                desc="Repositori institusi berisi karya akhir mahasiswa, penelitian dosen, dan dokumen akademik UMPO."
                link="http://eprints.umpo.ac.id/"
              />
              <SystemCard 
                title="Springer Nature"
                subtitle="Jurnal & Buku Sains/Teknologi"
                icon="ri-file-paper-2-line"
                color="red"
                desc="Penerbit global ternama yang menyajikan literatur akademik berkualitas tinggi di berbagai bidang ilmu."
                link="https://link.springer.com/"
              />
              <SystemCard 
                title="Emerald Insight"
                subtitle="Riset Bisnis & Ilmu Sosial"
                icon="ri-file-text-line"
                color="teal"
                desc="Fokus utama pada penelitian di bidang manajemen, ekonomi, dan pendidikan dari penerbit terkemuka dunia."
                link="https://www.emerald.com/insight/"
              />
              <SystemCard 
                title="Elsevier Scopus"
                subtitle="Indeks Sitasi Internasional"
                icon="ri-global-line"
                color="purple"
                desc="Database abstrak dan sitasi terbesar untuk menelusuri literatur ilmiah global yang terakreditasi."
                link="https://www.scopus.com/"
              />
            </div>
          </section>
        )}

        {activeTab === "resultsSection" && (
          <section id="resultsSection" className="tab-content active">
            <div className="results-header">
              <h2>Menampilkan Hasil untuk: "<span>{query || "-"}</span>"</h2>
              <div className="results-meta">
                <div className="sort-wrapper">
                  <i className="ri-sort-desc"></i>
                  <select value={sortOrder} onChange={(e) => handleSort(e.target.value)}>
                    <option value="relevance">Relevansi</option>
                    <option value="newest">Terbaru</option>
                    <option value="oldest">Terlama</option>
                  </select>
                  <i className="ri-arrow-down-s-line arrow-icon"></i>
                </div>
              </div>
            </div>
            
            <div id="resultsGrid" className="results-grid">
              {isLoading && <SkeletonCards />}
              {!isLoading && searchResults.length === 0 && (
                <div className="empty-state">
                  <i className="ri-search-2-line"></i>
                  <p>Silakan masukkan kata kunci di kolom pencarian di atas.</p>
                </div>
              )}
              {searchResults.map((res, i) => (
                <ResultCard key={i} res={res} />
              ))}
            </div>
          </section>
        )}

        {activeTab === "statsSection" && (
          <section id="statsSection" className="tab-content active">
            <h2 className="content-title">Data Aktivitas Katalog</h2>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon pulse"><i className="ri-pulse-line"></i></div>
                <div className="stat-info">
                  <span>{onlineCount}</span>
                  <p>Pengunjung Online Saat Ini</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon"><i className="ri-map-pin-line"></i></div>
                <div className="stat-info">
                  <span>{userLocation}</span>
                  <p>Lokasi Akses Anda</p>
                </div>
              </div>
            </div>

            <div className="realtime-details">
              <div className="visitor-list-box">
                <h3><i className="ri-group-line"></i> Siapa Saja yang Online:</h3>
                <ul className="live-list">
                  {activeCities.length === 0 ? (
                    <li>Menghubungkan ke jaringan...</li>
                  ) : (
                    activeCities.map((city, i) => (
                      <li key={i}><i className="ri-user-location-line"></i> {city}</li>
                    ))
                  )}
                </ul>
              </div>
              <div className="history-list-box">
                <div className="history-header">
                  <h3><i className="ri-history-line"></i> Riwayat Pencarian:</h3>
                  {history.length > 0 && (
                    <button onClick={clearAllHistory} className="btn-clear-all" title="Hapus Semua Riwayat">
                      <i className="ri-delete-bin-7-line"></i> Hapus Semua
                    </button>
                  )}
                </div>
                <div className="history-tags">
                  {history.length === 0 ? (
                    <span className="empty-msg">Belum ada riwayat.</span>
                  ) : (
                    history.map((h, i) => (
                      <div key={i} className="history-tag">
                        <span 
                          className="history-text"
                          onClick={() => {
                            searchInputRef.current.value = h;
                            handleSearch();
                          }}
                        >
                          {h}
                        </span>
                        <button 
                          className="btn-delete-history"
                          onClick={() => removeFromHistory(i)}
                        >
                          <i className="ri-close-line"></i>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="main-footer">
        <p>&copy; 2026 Katalog Terpadu Perpustakaan UMPO. All rights reserved.</p>
      </footer>

      {showBackToTop && (
        <button 
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="back-to-top"
        >
          <i className="ri-arrow-up-line"></i>
        </button>
      )}
    </>
  );
}

function SystemCard({ title, subtitle, icon, color, desc, link }) {
  return (
    <div className={`system-card border-${color}`}>
      <div className="card-header">
        <div className={`card-icon bg-${color}`}><i className={icon}></i></div>
        <div className="card-title">
          <h3>{title}</h3>
          <span>{subtitle}</span>
        </div>
      </div>
      <p>{desc}</p>
      <div className="card-footer">
        <span className="status-ok"><i className="ri-checkbox-circle-fill"></i> Terhubung</span>
        <a href={link || "#"} target="_blank" className="link-action">Akses <i className="ri-arrow-right-line"></i></a>
      </div>
    </div>
  );
}

function ResultCard({ res }) {
  const [cover, setCover] = useState(res.cover);

  useEffect(() => {
    const getCover = async () => {
      // Izinkan pencarian cover untuk semua sumber kecuali OPAC/Buku yang biasanya sudah punya link cover sendiri
      if (!res.cover && !res.source.includes("OPAC") && res.source !== "Buku") {
        try {
          // Strategi 1: Cari lewat ISSN di Google Books
          let found = false;
          if (res.issn) {
            const cleanIssn = res.issn.replace('-', '');
            const resIssn = await fetch(`https://www.googleapis.com/books/v1/volumes?q=issn:${cleanIssn}&maxResults=1`);
            const dataIssn = await resIssn.json();
            if (dataIssn.items && dataIssn.items[0].volumeInfo.imageLinks) {
              setCover(dataIssn.items[0].volumeInfo.imageLinks.thumbnail.replace('http:', 'https:'));
              found = true;
            }

            // Strategi 1a: Coba format asli (dengan dash) jika tanpa dash gagal
            if (!found) {
              const resIssnDash = await fetch(`https://www.googleapis.com/books/v1/volumes?q=issn:${res.issn}&maxResults=1`);
              const dataIssnDash = await resIssnDash.json();
              if (dataIssnDash.items && dataIssnDash.items[0].volumeInfo.imageLinks) {
                setCover(dataIssnDash.items[0].volumeInfo.imageLinks.thumbnail.replace('http:', 'https:'));
                found = true;
              }
            }
            
            // Strategi 1b: Jika Google Books gagal, coba OpenLibrary (Sangat efektif untuk ISSN)
            if (!found) {
              const olUrl = `https://covers.openlibrary.org/b/issn/${res.issn}-M.jpg?default=false`;
              try {
                const olRes = await fetch(olUrl);
                if (olRes.ok) {
                  setCover(olUrl);
                  found = true;
                }
              } catch(e) {}
            }
          }

          // Strategi 2: Cari lewat Nama Jurnal + Nama Penerbit
          if (!found && res.journalTitle) {
            // Jika sumber adalah Scopus, gunakan brand "Elsevier" untuk pencarian yang lebih akurat
            const searchBrand = res.source === "Scopus" ? "Elsevier" : res.source.replace(" UMPO", "");
            const searchQuery = `${res.journalTitle} ${searchBrand} journal cover`;
            const resJournal = await fetch(`https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(searchQuery)}&maxResults=1`);
            const dataJournal = await resJournal.json();
            if (dataJournal.items && dataJournal.items[0].volumeInfo.imageLinks) {
              setCover(dataJournal.items[0].volumeInfo.imageLinks.thumbnail.replace('http:', 'https:'));
              found = true;
            }
          }

          // Strategi 3: Fallback ke Judul Artikel Ringkas + Brand
          if (!found) {
            const searchBrand = res.source === "Scopus" ? "Elsevier" : res.source.replace(" UMPO", "");
            const shortTitle = res.title.split(' ').slice(0, 5).join(' ');
            const resTitle = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(shortTitle)} ${searchBrand}&maxResults=1`);
            const dataTitle = await resTitle.json();
            if (dataTitle.items && dataTitle.items[0].volumeInfo.imageLinks) {
              setCover(dataTitle.items[0].volumeInfo.imageLinks.thumbnail.replace('http:', 'https:'));
              found = true;
            }
          }

          // Strategi 4: Terakhir, coba scrape langsung dari website jurnal (Sangat Efektif untuk OJS UMPO)
          if (!found && res.link && res.link.includes('http')) {
            try {
              const scrapeRes = await fetch(`/api/get-journal-cover?url=${encodeURIComponent(res.link)}`);
              const contentType = scrapeRes.headers.get('content-type') || '';
              if (scrapeRes.ok && contentType.includes('application/json')) {
                const scrapeData = await scrapeRes.json();
                if (scrapeData.coverUrl) {
                  setCover(scrapeData.coverUrl);
                }
              }
            } catch (e) {
              // Diam saja jika API tidak tersedia (mode static/XAMPP)
            }
          }
        } catch (err) {
          console.warn('Gagal memuat cover:', err);
        }
      }
    };

    if (!cover) {
      getCover();
    }
  }, [res]);

  return (
    <div className="result-card">
      <div className="result-card-inner">
        {cover ? (
          <img src={cover} alt="Cover" className="result-cover" />
        ) : (
          <div className={`result-cover-placeholder bg-${res.source.toLowerCase().replace(" ", "-")}`}>
            <div className="cover-content">
              <i className={res.source.includes("OJS") ? "ri-article-line" : res.source.includes("Repo") ? "ri-database-2-line" : "ri-book-3-line"}></i>
              <span className="cover-source">{res.source}</span>
              <div className="cover-divider"></div>
              <span className="cover-brand">UMPO Digital</span>
            </div>
          </div>
        )}
        <div className="result-content">
          <div className={`result-badge badge-${res.source.toLowerCase()}`}>{res.source}</div>
          <h3 className="result-title">{res.title}</h3>
          <p className="result-author"><i className="ri-user-3-line"></i> {res.author || "Anonim"}</p>
          <p className="result-meta"><i className="ri-calendar-line"></i> {res.year}</p>
          <p className="result-desc">{res.desc ? res.desc.substring(0, 100) + "..." : ""}</p>
          <a href={res.link} target="_blank" className="btn-visit">
            Lihat Katalog <i className="ri-arrow-right-up-line"></i>
          </a>
        </div>
      </div>
    </div>
  );
}

function SkeletonCards() {
  return Array(3).fill(0).map((_, i) => (
    <div key={i} className="skeleton-card" style={{ background: "#fff", height: "220px", borderRadius: "1rem", border: "1px solid #eee" }} />
  ));
}
