// Villes et communes de Côte d'Ivoire proposées lors de la création d'un salon.
// Les coordonnées sont celles du centre de la localité (approximatives) :
// elles servent à placer le salon sur la carte et à le trouver par proximité.

export interface IvoryCoastCity {
  id: string;
  name: string;
  /** Ville de rattachement pour une commune (ex. Abidjan), sinon la région. */
  area: string;
  latitude: number;
  longitude: number;
}

const city = (name: string, area: string, latitude: number, longitude: number): IvoryCoastCity => ({
  id: `${area}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  name,
  area,
  latitude,
  longitude,
});

export const IVORY_COAST_CITIES: IvoryCoastCity[] = [
  // Grand Abidjan
  city('Cocody', 'Abidjan', 5.3600, -3.9800),
  city('Plateau', 'Abidjan', 5.3197, -4.0167),
  city('Marcory', 'Abidjan', 5.3000, -3.9833),
  city('Treichville', 'Abidjan', 5.2917, -4.0083),
  city('Koumassi', 'Abidjan', 5.2833, -3.9500),
  city('Port-Bouët', 'Abidjan', 5.2500, -3.9333),
  city('Yopougon', 'Abidjan', 5.3333, -4.0833),
  city('Abobo', 'Abidjan', 5.4167, -4.0167),
  city('Adjamé', 'Abidjan', 5.3667, -4.0167),
  city('Attécoubé', 'Abidjan', 5.3333, -4.0333),
  city('Bingerville', 'Abidjan', 5.3550, -3.8853),
  city('Anyama', 'Abidjan', 5.4944, -4.0517),
  city('Songon', 'Abidjan', 5.3167, -4.2667),

  // Autres villes
  city('Yamoussoukro', 'Bélier', 6.8206, -5.2767),
  city('Bouaké', 'Gbêkê', 7.6906, -5.0300),
  city('San-Pédro', 'San-Pédro', 4.7485, -6.6363),
  city('Daloa', 'Haut-Sassandra', 6.8774, -6.4502),
  city('Korhogo', 'Poro', 9.4580, -5.6296),
  city('Man', 'Tonkpi', 7.4125, -7.5538),
  city('Gagnoa', 'Gôh', 6.1319, -5.9506),
  city('Divo', 'Lôh-Djiboua', 5.8372, -5.3572),
  city('Abengourou', 'Indénié-Djuablin', 6.7297, -3.4964),
  city('Soubré', 'Nawa', 5.7856, -6.6083),
  city('Séguéla', 'Worodougou', 7.9611, -6.6731),
  city('Bondoukou', 'Gontougo', 8.0402, -2.8000),
  city('Odienné', 'Kabadougou', 9.5051, -7.5643),
  city('Grand-Bassam', 'Sud-Comoé', 5.2000, -3.7333),
  city('Bonoua', 'Sud-Comoé', 5.2725, -3.5961),
  city('Aboisso', 'Sud-Comoé', 5.4667, -3.2000),
  city('Assinie', 'Sud-Comoé', 5.1347, -3.2817),
  city('Dabou', 'Grands-Ponts', 5.3256, -4.3768),
  city('Jacqueville', 'Grands-Ponts', 5.2050, -4.4147),
  city('Grand-Lahou', 'Grands-Ponts', 5.1367, -5.0236),
  city('Agboville', 'Agnéby-Tiassa', 5.9280, -4.2131),
  city('Tiassalé', 'Agnéby-Tiassa', 5.8983, -4.8228),
  city('Adzopé', 'La Mé', 6.1072, -3.8603),
  city('Akoupé', 'La Mé', 6.3833, -3.8833),
  city('Alépé', 'La Mé', 5.5000, -3.6667),
  city('Sassandra', 'Gbôklé', 4.9500, -6.0833),
  city('Tabou', 'San-Pédro', 4.4231, -7.3528),
  city('Dimbokro', "N'Zi", 6.6467, -4.7056),
  city('Bongouanou', 'Moronou', 6.6517, -4.2041),
  city('Arrah', 'Moronou', 6.6734, -3.9694),
  city('Daoukro', 'Iffou', 7.0591, -3.9631),
  city('Toumodi', 'Bélier', 6.5572, -5.0189),
  city('Tiébissou', 'Bélier', 7.1581, -5.2247),
  city('Didiévi', 'Bélier', 7.1286, -4.8989),
  city('Bouaflé', 'Marahoué', 6.9903, -5.7442),
  city('Sinfra', 'Marahoué', 6.6210, -5.9114),
  city('Zuénoula', 'Marahoué', 7.4303, -6.0505),
  city('Oumé', 'Gôh', 6.3833, -5.4167),
  city('Lakota', 'Lôh-Djiboua', 5.8500, -5.6833),
  city('Issia', 'Haut-Sassandra', 6.4922, -6.5856),
  city('Vavoua', 'Haut-Sassandra', 7.3819, -6.4778),
  city('Duékoué', 'Guémon', 6.7419, -7.3492),
  city('Guiglo', 'Cavally', 6.5436, -7.4933),
  city('Danané', 'Tonkpi', 7.2596, -8.1550),
  city('Biankouma', 'Tonkpi', 7.7389, -7.6136),
  city('Touba', 'Bafing', 8.2833, -7.6833),
  city('Mankono', 'Béré', 8.0586, -6.1897),
  city('Béoumi', 'Gbêkê', 7.6740, -5.5809),
  city('Sakassou', 'Gbêkê', 7.4546, -5.2926),
  city("M'Bahiakro", 'Iffou', 7.4561, -4.3392),
  city('Katiola', 'Hambol', 8.1333, -5.1000),
  city('Dabakala', 'Hambol', 8.3633, -4.4333),
  city('Niakaramandougou', 'Hambol', 8.6603, -5.2911),
  city('Ferkessédougou', 'Tchologo', 9.5928, -5.1983),
  city('Boundiali', 'Bagoué', 9.5217, -6.4869),
  city('Tengréla', 'Bagoué', 10.4869, -6.4097),
  city('Agnibilékrou', 'Indénié-Djuablin', 7.1311, -3.2042),
  city('Tanda', 'Gontougo', 7.8034, -3.1683),
  city('Bouna', 'Bounkani', 9.2667, -3.0000),
];

const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Recherche insensible aux accents, tirets et majuscules ; les noms qui commencent par la saisie d'abord. */
export const searchCities = (query: string): IvoryCoastCity[] => {
  const q = normalize(query);
  if (!q) return IVORY_COAST_CITIES;
  const starts: IvoryCoastCity[] = [];
  const contains: IvoryCoastCity[] = [];
  for (const c of IVORY_COAST_CITIES) {
    const name = normalize(c.name);
    const area = normalize(c.area);
    if (name.startsWith(q)) starts.push(c);
    else if (name.includes(q) || area.startsWith(q)) contains.push(c);
  }
  return [...starts, ...contains];
};

/** Libellé enregistré comme adresse du salon : « Cocody, Abidjan » ou « Bouaké ». */
export const cityLabel = (c: IvoryCoastCity) => (c.area === 'Abidjan' ? `${c.name}, Abidjan` : c.name);

export default IVORY_COAST_CITIES;
