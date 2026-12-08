import "./FoodStory.css";


export function FoodStory() {
  return (
    <figure className="hero-art food-story">
      <div className="book-story-picture">
        <picture>
          <source media="(prefers-reduced-motion: reduce)" srcSet="/images/participation/pho-nhay-tinh.png" />
          <img src="/images/participation/pho-nhay-goc.gif" width="650" height="595"
            alt="Tô phở giấy nhún nhẹ trên cuốn sổ tay món ngon" fetchPriority="high" />
        </picture>
        <svg viewBox="0 0 650 595" aria-hidden="true">
          <defs>
            <linearGradient id="paper-route"><stop stopColor="#ffe5b7"/><stop offset="1" stopColor="#f9dcb0"/></linearGradient>
          </defs>
          <path d="M101 325 C110 305 129 301 145 305 C163 307 178 316 179 331 C179 347 158 354 130 360" className="story-erase-trail"/>
          <path d="M130 360 C150 355 170 344 172 330 C174 316 155 304 137 295" className="story-redraw-trail"/>
          <path d="M503 239 h50 v65 h-50z" fill="url(#paper-route)"/>
          <g transform="rotate(5 528 274)">
            <rect x="510" y="243" width="36" height="59" rx="7" fill="#264834" stroke="#173626" strokeWidth="2"/>
            <rect x="515" y="251" width="26" height="40" rx="3" fill="#f8efcd"/>
            <path d="M528 260a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7Z" fill="#659348"/>
            <circle cx="528" cy="267" r="2.6" fill="#fff5d1"/><circle cx="528" cy="296" r="1.7" fill="#f8efcd"/>
          </g>
          <g className="story-steam">
            <path d="M329 124C311 101 315 88 334 69C348 53 359 40 343 24" />
            <path d="M357 123C347 109 352 97 363 87C372 78 379 66 374 54" />
          </g>
        </svg>
      </div>
    </figure>
  );
}
