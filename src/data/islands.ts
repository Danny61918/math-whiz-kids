/** Scenery of the island. New ones open with finished building missions, never with coins. */
export interface IslandTheme {
    id: string;
    nameEn: string;
    nameZh: string; // zh-TW wording
    icon: string;
    /** Finished missions needed. */
    needs: number;
    ground: [string, string]; // checkerboard
    rim: string;
    soil: string;
    rock: string;
    sky: [string, string, string]; // top, middle, bottom
    /** Dark sky with stars, also by day. */
    stars?: boolean;
}

export const islandThemes: IslandTheme[] = [
    { id: 'meadow', nameEn: 'Meadow', nameZh: '草原', icon: '🌳', needs: 0, ground: ['#86d36b', '#93dd78'], rim: '#6fbf57', soil: '#b98252', rock: '#9a6a43', sky: ['#38bdf8', '#bae6fd', '#ffedd5'] },
    { id: 'beach', nameEn: 'Beach', nameZh: '沙灘', icon: '🏖️', needs: 1, ground: ['#f5dfa3', '#fae8b8'], rim: '#38bdd8', soil: '#e3bd78', rock: '#c39a5f', sky: ['#22d3ee', '#a5f3fc', '#fef3c7'] },
    { id: 'snow', nameEn: 'Snow', nameZh: '雪地', icon: '⛄', needs: 3, ground: ['#cfe0f0', '#e2edf7'], rim: '#ffffff', soil: '#a9c6df', rock: '#7f9db9', sky: ['#7dd3fc', '#e0f2fe', '#f5f3ff'] },
    { id: 'candy', nameEn: 'Candy', nameZh: '糖果', icon: '🍭', needs: 5, ground: ['#fbcfe8', '#fde2f1'], rim: '#f9a8d4', soil: '#8b5a3c', rock: '#6f4329', sky: ['#c084fc', '#fbcfe8', '#fef9c3'] },
    { id: 'moon', nameEn: 'Moon', nameZh: '月球', icon: '🌙', needs: 7, ground: ['#b8bfcc', '#c5cbd6'], rim: '#a3abba', soil: '#7d8596', rock: '#5f6778', sky: ['#0f172a', '#312e81', '#6d28d9'], stars: true },
];

export const NIGHT_SKY: [string, string, string] = ['#0b1026', '#1e2a5a', '#3b3f7a'];

export function getIslandTheme(id: string, finished: number): IslandTheme {
    const found = islandThemes.find((theme) => theme.id === id);
    return found && found.needs <= finished ? found : islandThemes[0];
}
