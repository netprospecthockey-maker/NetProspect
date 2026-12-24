// Provisional draft-year grades for the December film review.
// Attribute order follows ATTRS in roster.js, including the goalie equivalents.
// A versioned player save always supersedes this initial estimate.
const FILM_CLASS='2026-12-23';
const FILM_GRADES={
  "Cooper McAslan": [83, 81, 87, 86, 85, 84],
  "Vilmer Salén Forsberg": [85, 86, 82, 77, 84, 86],
  "Ben Geiger": [86, 75, 85, 78, 87, 86],
  "Ben Harvey": [83, 80, 84, 83, 81, 80],
  "Riley Zupfer": [81, 81, 85, 85, 78, 76],
  "Artyom Katsuro": [82, 85, 82, 84, 76, 74],
  "Ilya Kuzminykh": [80, 87, 80, 84, 75, 76],
  "Brenner Lammens": [81, 83, 80, 80, 81, 83],
  "Oliver Botka": [82, 77, 82, 80, 82, 81],
  "Carter Esler": [82, 82, 80, 76, 81, 82],
  "Nolan Snyder": [81, 82, 82, 83, 76, 74],
  "Filip Kovalcik": [82, 77, 83, 84, 78, 76],
  "Max Poikela": [81, 79, 84, 82, 76, 75],
  "Ilya Kolomytsev": [81, 82, 81, 82, 76, 74],
  "Jonas Vanicek": [82, 79, 82, 81, 78, 75],
  "Ilya Kolmakov": [80, 78, 83, 83, 76, 75],
  "Calder Hamilton": [81, 79, 80, 81, 79, 78],
  "Matyas Cancik": [81, 81, 80, 82, 74, 74],
  "Niklas Borgström": [80, 78, 83, 82, 75, 74],
  "Odin Vauhkonen": [86, 78, 85, 87, 81, 81],
  "Tyler Hinde": [85, 83, 83, 83, 80, 82],
  "Carsten Leyerzapf": [83, 84, 82, 76, 83, 84],
  "Noah Laus": [80, 84, 83, 82, 81, 81],
  "Johnny McLaughlin": [81, 83, 80, 82, 77, 77],
  "Matas Janulis": [82, 78, 82, 82, 79, 77],
  "Royden Smith": [81, 81, 80, 75, 81, 81],
  "Max Delisle": [81, 80, 81, 82, 77, 75]
};
const isFilmProspect=p=>Object.hasOwn(FILM_GRADES,p.name);
const showNewGrade=p=>isNewProspect(p)||(BOARD_RELEASE===FILM_CLASS&&isFilmProspect(p));

