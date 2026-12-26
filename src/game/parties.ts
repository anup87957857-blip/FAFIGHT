export interface Party {
  id: string;
  name: string; // short name on the ball & leaderboard
  leader: string; // leader's name
  color: string;
  symbol: string; // emoji fallback / emblem
  photo: string; // url or data-url
  wiki: string; // wikipedia title used as a fallback photo source
}

export const DEFAULT_PARTIES: Party[] = [
  {
    id: "bjp",
    name: "BJP",
    leader: "Narendra Modi",
    color: "#ff8a1f",
    symbol: "🪷",
    photo: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/ba/Narendra_Modi_Portrait_2026.jpg/330px-Narendra_Modi_Portrait_2026.jpg",
    wiki: "Narendra_Modi",
  },
  {
    id: "inc",
    name: "Congress",
    leader: "Rahul Gandhi",
    color: "#1e9bff",
    symbol: "✋",
    photo: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Rahul_Gandhi.png/330px-Rahul_Gandhi.png",
    wiki: "Rahul_Gandhi",
  },
  {
    id: "aap",
    name: "AAP",
    leader: "Arvind Kejriwal",
    color: "#ffd21f",
    symbol: "🧹",
    photo: "https://upload.wikimedia.org/wikipedia/commons/8/81/Arvind_Kejriwal_2022_Official_Portrait.jpg",
    wiki: "Arvind_Kejriwal",
  },
  {
    id: "sp",
    name: "SP",
    leader: "Akhilesh Yadav",
    color: "#e53935",
    symbol: "🚲",
    photo: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/02/Shri_Akhilesh_Yadav.png/330px-Shri_Akhilesh_Yadav.png",
    wiki: "Akhilesh_Yadav",
  },
];

const KEY = "ballrun3d-parties-v1";

export function loadParties(): Party[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_PARTIES;
    const saved = JSON.parse(raw) as Partial<Party>[];
    return DEFAULT_PARTIES.map((d, i) => ({ ...d, ...(saved[i] ?? {}), id: d.id }));
  } catch {
    return DEFAULT_PARTIES;
  }
}

export function saveParties(parties: Party[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(parties));
  } catch {
    /* storage full or unavailable */
  }
}

export function clearParties() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Resize an uploaded image to a small square JPEG data-url (so it fits in localStorage). */
export function fileToSquareDataUrl(file: File, size = 192): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d")!;
      const s = Math.max(size / img.width, size / img.height);
      const dw = img.width * s;
      const dh = img.height * s;
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2 - Math.max(0, dh - size) * 0.25, dw, dh);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

// ---------- photo loading (with Wikipedia fallback) ----------
const imgCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function loadLeaderPhoto(party: Party): Promise<HTMLImageElement | null> {
  const key = `${party.id}|${party.photo}`;
  const cached = imgCache.get(key);
  if (cached) return cached;
  const p = (async () => {
    if (party.photo) {
      const img = await loadImage(party.photo);
      if (img) return img;
    }
    // fallback: ask Wikipedia for the current portrait
    if (party.wiki) {
      try {
        const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(party.wiki)}`);
        const json = (await res.json()) as { thumbnail?: { source?: string } };
        const src = json.thumbnail?.source;
        if (src) return await loadImage(src);
      } catch {
        /* offline */
      }
    }
    return null;
  })();
  imgCache.set(key, p);
  return p;
}
