"use strict";

// Mirrors every country in the game's country picker, grouped into its career region.
const COUNTRIES_BY_REGION = {
  eu: [
    "Albania", "Andorra", "Armenia", "Austria", "Azerbaijan", "Belarus", "Belgium",
    "Bosnia and Herzegovina", "Bulgaria", "Croatia", "Cyprus", "Czech Republic",
    "Denmark", "England", "Estonia", "Finland", "France", "Georgia", "Germany",
    "Greece", "Hungary", "Iceland", "Ireland", "Italy", "Kosovo", "Latvia",
    "Liechtenstein", "Lithuania", "Luxembourg", "Malta", "Moldova", "Monaco",
    "Montenegro", "Netherlands", "North Macedonia", "Northern Ireland", "Norway",
    "Poland", "Portugal", "Romania", "Russia", "San Marino", "Scotland", "Serbia",
    "Slovakia", "Slovenia", "Spain", "Sweden", "Switzerland", "Ukraine",
    "United Kingdom", "Vatican City", "Wales"
  ],
  na: [
    "Antigua and Barbuda", "Bahamas", "Barbados", "Belize", "Canada", "Costa Rica",
    "Cuba", "Dominica", "Dominican Republic", "El Salvador", "Grenada", "Guatemala",
    "Haiti", "Honduras", "Jamaica", "Mexico", "Nicaragua", "Panama", "Puerto Rico",
    "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines",
    "Trinidad and Tobago", "United States"
  ],
  sam: [
    "Argentina", "Bolivia", "Brazil", "Chile", "Colombia", "Ecuador", "Guyana",
    "Paraguay", "Peru", "Suriname", "Uruguay", "Venezuela"
  ],
  oce: [
    "Australia", "Fiji", "Kiribati", "Marshall Islands", "Micronesia", "Nauru",
    "New Zealand", "Palau", "Papua New Guinea", "Samoa", "Solomon Islands", "Tonga",
    "Tuvalu", "Vanuatu"
  ],
  mena: [
    "Algeria", "Bahrain", "Djibouti", "Egypt", "Iran", "Iraq", "Israel", "Jordan",
    "Kuwait", "Lebanon", "Libya", "Mauritania", "Morocco", "Oman", "Palestine",
    "Qatar", "Saudi Arabia", "Sudan", "Syria", "Tunisia", "Turkey",
    "United Arab Emirates", "Yemen"
  ],
  apac: [
    "Afghanistan", "Bangladesh", "Bhutan", "Brunei", "Cambodia", "China", "East Timor",
    "Hong Kong", "India", "Indonesia", "Japan", "Kazakhstan", "Kyrgyzstan", "Laos",
    "Malaysia", "Maldives", "Mongolia", "Myanmar", "Nepal", "North Korea", "Pakistan",
    "Philippines", "Singapore", "South Korea", "Sri Lanka", "Taiwan", "Tajikistan",
    "Thailand", "Turkmenistan", "Uzbekistan", "Vietnam"
  ],
  ssa: [
    "Angola", "Benin", "Botswana", "Burkina Faso", "Burundi", "Cameroon", "Cape Verde",
    "Central African Republic", "Chad", "Comoros", "Democratic Republic of the Congo",
    "Equatorial Guinea", "Eritrea", "Eswatini", "Ethiopia", "Gabon", "Gambia", "Ghana",
    "Guinea", "Guinea-Bissau", "Ivory Coast", "Kenya", "Lesotho", "Liberia", "Madagascar",
    "Malawi", "Mali", "Mauritius", "Mozambique", "Namibia", "Niger", "Nigeria",
    "Republic of the Congo", "Réunion", "Rwanda", "Sao Tome and Principe", "Senegal",
    "Seychelles", "Sierra Leone", "Somalia", "South Africa", "South Sudan", "Tanzania",
    "Togo", "Uganda", "Zambia", "Zimbabwe"
  ]
};

const COUNTRY_REGION = Object.create(null);
for (const [region, countries] of Object.entries(COUNTRIES_BY_REGION)) {
  for (const country of countries) {
    if (COUNTRY_REGION[country]) throw new Error("Country assigned to multiple regions: " + country);
    COUNTRY_REGION[country] = region;
  }
}

const COUNTRIES = Object.keys(COUNTRY_REGION).sort((a, b) => a.localeCompare(b));
const COUNTRY_BY_LOWERCASE = new Map(COUNTRIES.map((country) => [country.toLocaleLowerCase(), country]));

function canonicalCountry(value) {
  const search = String(value || "").trim();
  return COUNTRY_BY_LOWERCASE.get(search.toLocaleLowerCase()) || null;
}

function regionForCountry(value) {
  const country = canonicalCountry(value);
  return country ? COUNTRY_REGION[country] : null;
}

module.exports = {
  COUNTRIES,
  COUNTRIES_BY_REGION,
  COUNTRY_REGION,
  canonicalCountry,
  regionForCountry
};
