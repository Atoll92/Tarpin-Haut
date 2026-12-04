/* The official courses as the home screen shows them (the gates themselves are OFFICIAL_COURSES of game-src/32-circuit.js): the two big
   courses and the sprints of about a minute (three on 3 December 2026, the calanques one on 4 December). */
import type { OfficialCourseId } from './types/tarpin';

export interface CourseInfo {
  id: OfficialCourseId;
  title: string;
  short: string;
  badge: string;
  kicker: string;
  desc: string;
  route: string;
  rule: string;
  km: number;
  gates: number;
  sprint: boolean;
  stages: string[];
}

export const COURSE_INFO: Record<OfficialCourseId, CourseInfo> = {
  'corniche-velodrome-cma': {
    id: 'corniche-velodrome-cma',
    title: 'La Corniche · Vélodrome → CMA CGM',
    short: 'La Corniche (Vélodrome → CMA CGM)',
    badge: 'Littoral',
    kicker: 'Circuit Littoral · 26 Portes · 10,5 km · 8 Quartiers',
    desc: 'Décollage du Vélodrome, le Prado jusqu’au David, puis montée au-dessus des villas et des pins du Roucas-Blanc. De la crête, face à la mer et au Frioul, plongeon sur la plage du Prophète. Ensuite la Corniche Kennedy au ras du parapet : Vallon de l’Oriol, Fausse-Monnaie, Malmousque. Piqué depuis l’église d’Endoume dans le Vallon des Auffes, sous le viaduc et à travers la Porte de l’Orient. Enfin les Catalans, le Pharo, l’entrée dans le Vieux-Port face à la Bonne Mère, La Major, les Docks et le sommet de la tour CMA CGM.',
    route: 'Vélodrome → Tour CMA CGM',
    rule: 'le compte à rebours part au décollage du Stade Vélodrome, réglé sur le meilleur temps de l’IA. Passez les 26 portes : crête du Roucas-Blanc, puis la Corniche Kennedy (Prophète, Vallon des Auffes, Porte de l’Orient, Catalans, Pharo, Vieux-Port, La Major) jusqu’au sommet de la tour CMA CGM avant qu’il n’arrive à zéro.',
    km: 10.5,
    gates: 26,
    sprint: false,
    stages: [
      '01–02 · Envol du Stade Vélodrome & Toit Vague',
      '03–04 · Avenue du Prado & Statue de David',
      '05–06 · Montée et crête du Roucas-Blanc',
      '07–10 · Plongeon sur le Prophète, Vallon de l’Oriol, Banc de la Corniche & Fausse-Monnaie',
      '11–13 · Malmousque, église d’Endoume & plongeon dans le Vallon des Auffes',
      '14–17 · Sous le viaduc des Auffes & à travers la Porte de l’Orient',
      '18–20 · Corniche Kennedy, Plage des Catalans & Jardins du Pharo',
      '21–23 · Passe du Vieux-Port, Rive-Neuve & Hôtel de Ville',
      '24–26 · La Major, Les Docks & Sommet Tour CMA CGM',
    ],
  },
  'grand-tour-marseille': {
    id: 'grand-tour-marseille',
    title: 'Grand Tour de Marseille',
    short: 'Grand Tour de Marseille',
    badge: 'Classique',
    kicker: 'Circuit Officiel · 24 Portes · 11,1 km',
    desc: 'Départ sous l’Ombrière, rase-mottes sur le Vieux-Port, ascension de la Bonne Mère, Palais Longchamp, La Friche et passage dans l’arche de la Porte d’Aix.',
    route: 'Ombrière → Vieux-Port',
    rule: 'le compte à rebours part au décollage sous l’Ombrière, réglé sur le meilleur temps de l’IA. Passez les 24 portes du Grand Tour (Bonne Mère, Castellane, La Plaine, Longchamp, Porte d’Aix, La Major) avant qu’il n’arrive à zéro.',
    km: 11.1,
    gates: 24,
    sprint: false,
    stages: [
      "01 · Sous L'Ombrière",
      '02–05 · Vieux-Port, Fort Saint-Jean & MUCEM',
      '06–10 · Cap du Pharo → Basilique Bonne Mère',
      '11–13 · Plongeon Vauban, Castellane & Le Kiosque',
      '14–16 · Cours Julien, La Plaine & Les Réformés',
      '17–19 · Palais Longchamp, La Friche & Saint-Charles',
      "20–21 · Passage dans l'arche de la Porte d'Aix",
      '22–24 · Le Panier, La Major & Sprint Vieux-Port',
    ],
  },
  'sprint-bonne-mere': {
    id: 'sprint-bonne-mere',
    title: 'Sprint · Descente de la Bonne Mère',
    short: 'Descente de la Bonne Mère',
    badge: 'Sprint',
    kicker: 'Sprint · 7 Portes · 1,9 km · une minute',
    desc: 'Envol du parvis de Notre-Dame de la Garde, la pente de l’Oratoire, l’abbaye Saint-Victor, le bassin de Carénage, puis le Vieux-Port d’une rive à l’autre jusqu’au quai des Belges.',
    route: 'Bonne Mère → Quai des Belges',
    rule: 'le compte à rebours part au décollage du parvis de la Bonne Mère, réglé sur le meilleur temps de l’IA. Sept portes en descente jusqu’au quai des Belges, avant qu’il n’arrive à zéro.',
    km: 1.9,
    gates: 7,
    sprint: true,
    stages: ['01–02 · Parvis de la Bonne Mère & Montée de l’Oratoire', '03–04 · Abbaye Saint-Victor & Bassin de Carénage', '05–07 · Rive-Neuve, Hôtel de Ville & Quai des Belges'],
  },
  'sprint-panier-major': {
    id: 'sprint-panier-major',
    title: 'Sprint · Slalom du Panier',
    short: 'Slalom du Panier',
    badge: 'Sprint',
    kicker: 'Sprint · 9 Portes · 1,5 km · une minute',
    desc: 'Du quai du Port, plongeon sur la place Villeneuve-Bargemon, montée des Accoules sur les toits du Panier, la place du Refuge, La Major, le J4 et le fort Saint-Jean jusqu’à la passe.',
    route: 'Quai du Port → Passe des Forts',
    rule: 'le compte à rebours part au décollage du quai du Port, réglé sur le meilleur temps de l’IA. Neuf portes entre les toits du Panier et la mer, avant qu’il n’arrive à zéro.',
    km: 1.5,
    gates: 9,
    sprint: true,
    stages: ['01–02 · Quai du Port & Place Villeneuve-Bargemon', '03–05 · Montée des Accoules, toits du Panier & place du Refuge', '06–09 · La Major, Esplanade du J4, Fort Saint-Jean & Passe des Forts'],
  },
  'sprint-auffes-pharo': {
    id: 'sprint-auffes-pharo',
    title: 'Sprint · Vallon des Auffes → Pharo',
    short: 'Vallon des Auffes → Pharo',
    badge: 'Sprint',
    kicker: 'Sprint · 9 Portes · 1,9 km · une minute',
    desc: 'Le petit port du Vallon des Auffes, sous le viaduc, à travers la Porte de l’Orient, la Corniche Kennedy, la plage des Catalans et les jardins du Pharo jusqu’à la passe du Vieux-Port.',
    route: 'Vallon des Auffes → Passe du Vieux-Port',
    rule: 'le compte à rebours part au décollage dans le Vallon des Auffes, réglé sur le meilleur temps de l’IA. Neuf portes le long de la mer jusqu’à la passe du Vieux-Port, avant qu’il n’arrive à zéro.',
    km: 1.9,
    gates: 9,
    sprint: true,
    stages: ['01–03 · Vallon des Auffes, son port & sous le viaduc', '04–06 · Monument de l’Armée d’Orient, Porte de l’Orient & Corniche Kennedy', '07–09 · Plage des Catalans, Jardins du Pharo & Passe du Vieux-Port'],
  },
  'sprint-goudes-callelongue': {
    id: 'sprint-goudes-callelongue',
    title: 'Sprint · Les Goudes → Callelongue → Maïre',
    short: 'Goudes → Maïre',
    badge: 'Sprint',
    kicker: 'Sprint · 7 Portes · 2,1 km · les calanques',
    desc: 'Du quai des Goudes par-dessus le village et le col jusqu’au port de Callelongue, puis au ras de l’eau le long des falaises de la Croisette jusqu’à l’île Maïre et la passe des Croisettes.',
    route: 'Les Goudes → Passe des Croisettes',
    rule: 'le compte à rebours part au décollage du quai des Goudes, réglé sur le meilleur temps de l’IA. Sept portes entre la garrigue et la mer, avant qu’il n’arrive à zéro.',
    km: 2.1,
    gates: 7,
    sprint: true,
    stages: ['01–02 · Village des Goudes & Col de Callelongue', '03–04 · Port & Calanque de Callelongue', '05–07 · Falaises de la Croisette, Île Maïre & Passe des Croisettes'],
  },
};

export const COURSE_ORDER: OfficialCourseId[] = ['corniche-velodrome-cma', 'grand-tour-marseille', 'sprint-bonne-mere', 'sprint-panier-major', 'sprint-auffes-pharo', 'sprint-goudes-callelongue'];
export const courseInfo = (id?: string | null): CourseInfo => COURSE_INFO[(id && id in COURSE_INFO ? id : 'corniche-velodrome-cma') as OfficialCourseId];
