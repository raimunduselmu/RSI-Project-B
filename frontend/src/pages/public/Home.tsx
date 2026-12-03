// SCR-00 Beranda (FSD-2.0) — desain G (unik)
import { Link } from 'react-router-dom';
import { useReveal } from '@/hooks/useReveal';
import { Icon, type IconName } from '@/components/ui';
import gerejaKampus from '@/assets/gereja-kampus-uns.jpg';

const SERVICES: { to: string; icon: IconName; title: string; desc: string }[] = [
  { to: '/calendar', icon: 'calendar', title: 'Cek Kalender', desc: 'Lihat ketersediaan ruangan dan aset Gereja Kampus.' },
  { to: '/borrow', icon: 'clipboard', title: 'Ajukan Peminjaman', desc: 'Pinjam ruangan atau barang untuk kegiatan Anda.' },
  { to: '/transparansi', icon: 'handHeart', title: 'Transparansi Donatur', desc: 'Ringkasan donasi dan aset hasil sumbangan.' },
  { to: '/liturgy/schedule', icon: 'book', title: 'Jadwal Ibadah', desc: 'Jadwal misa, ibadah, dan kegiatan terbaru.' },
  { to: '/pastoral/intentions', icon: 'church', title: 'Intensi & Pendampingan', desc: 'Misa intensi, konseling, atau kunjungan.' },
  { to: '/status', icon: 'search', title: 'Cek Status', desc: 'Pantau pengajuan dengan kode lacak.' },
];

export default function Home() {
  const servicesRef = useReveal<HTMLDivElement>();
  return (
    <div className="-mt-10">
      {/* ===== hero: teks kiri, foto gereja kanan ===== */}
      <section className="grid items-center gap-10 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14 lg:py-20">
        <div>
          <div className="max-w-xl">
            <h1 className="anim-fade-up font-display text-5xl leading-[1.03] text-ink sm:text-6xl">
              Layanan Gereja Kampus, dalam satu tempat.
            </h1>
            <p className="anim-fade-up mt-5 max-w-lg text-base leading-relaxed text-ink/75 [animation-delay:120ms]">
              Sistem Informasi Manajemen Terpadu Gereja Kampus KMK UNS menyatukan peminjaman sarana, jadwal ibadah, kegiatan, layanan pastoral, dan transparansi donasi. Umat dan tamu dapat memakainya tanpa login.
            </p>
          </div>
        </div>
        <div className="anim-fade-up relative [animation-delay:200ms]">
          <div className="absolute -inset-4 -z-10 rounded-[28px] bg-ember-500/15 blur-2xl" aria-hidden />
          <div className="overflow-hidden rounded-2xl shadow-glass ring-1 ring-ember-500/15">
            <img src={gerejaKampus} alt="Gereja Kampus Universitas Sebelas Maret" className="hero-photo aspect-[4/3] w-full object-cover object-[80%_center]" />
          </div>
        </div>
      </section>

      {/* latar animasi oranye untuk bagian bawah beranda */}
      <div className="home-bg" aria-hidden>
        <div className="home-lines" />
        <div className="home-blob home-blob-1" />
        <div className="home-blob home-blob-2" />
        <div className="home-blob home-blob-3" />
      </div>

      {/* ===== layanan publik ===== */}
      <section ref={servicesRef} className="border-t border-ember-500/15 pb-6 pt-14">
        <div className="reveal text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-ember-600">Layanan Publik</p>
          <h2 className="mt-2 font-display text-4xl font-normal text-ink">Layanan untuk umat dan tamu</h2>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {SERVICES.map((s, i) => (
            <Link
              key={s.to}
              to={s.to}
              style={{ transitionDelay: `${i * 70}ms` }}
              className="reveal group flex flex-col items-center rounded-2xl border border-slate-900/[0.07] bg-white/90 px-4 py-6 text-center shadow-glass backdrop-blur transition-colors hover:border-ember-400/60"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-ember-500/10 text-ember-600 transition duration-300 group-hover:scale-110 group-hover:bg-ember-500 group-hover:text-white">
                <Icon name={s.icon} size={22} />
              </span>
              <h3 className="mt-4 text-[15px] font-semibold text-ink">{s.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ink/60">{s.desc}</p>
              <span className="mt-auto inline-flex items-center gap-1 pt-4 text-xs font-semibold text-ember-600 transition group-hover:gap-2">
                Buka <Icon name="arrowRight" size={13} />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
