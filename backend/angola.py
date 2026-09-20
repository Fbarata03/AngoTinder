"""
Single source of truth for Angolan geography — provinces and their municipalities.
Both the auth/register validation and the discovery filters import from here so the
list never drifts between backend and (mirrored) frontend.
"""

# 21 provinces (post-2024 territorial reform, incl. Icolo e Bengo, Moxico Leste, Cuando).
PROVINCES: list[str] = [
    "Cabinda", "Zaire", "Uíge", "Bengo", "Luanda", "Icolo e Bengo",
    "Cuanza Norte", "Cuanza Sul", "Malanje", "Lunda Norte", "Lunda Sul",
    "Moxico", "Moxico Leste", "Bié", "Huambo", "Benguela",
    "Namibe", "Huíla", "Cunene", "Cubango", "Cuando",
]

# Municipalities per province. Kept pragmatic (main municípios / comunas people
# would recognise), not every administrative subdivision.
MUNICIPALITIES: dict[str, list[str]] = {
    "Cabinda": ["Cabinda", "Belize", "Buco-Zau", "Cacongo"],
    "Zaire": ["Mbanza Kongo", "Soyo", "Nzeto", "Tomboco", "Cuimba", "Noqui"],
    "Uíge": ["Uíge", "Negage", "Maquela do Zombo", "Songo", "Damba", "Bungo", "Puri"],
    "Bengo": ["Caxito", "Dande", "Ambriz", "Nambuangongo", "Bula Atumba", "Dembos", "Pango Aluquém"],
    "Luanda": ["Luanda", "Belas", "Cacuaco", "Cazenga", "Viana", "Kilamba Kiaxi", "Talatona", "Ícolo e Bengo", "Quilamba"],
    "Icolo e Bengo": ["Catete", "Bom Jesus", "Cabiri", "Quiminha", "Bela Vista"],
    "Cuanza Norte": ["Ndalatando", "Cazengo", "Golungo Alto", "Cambambe", "Lucala", "Banga", "Bolongongo"],
    "Cuanza Sul": ["Sumbe", "Porto Amboim", "Gabela", "Amboim", "Quibala", "Waku Kungo", "Cela", "Seles"],
    "Malanje": ["Malanje", "Calandula", "Cacuso", "Cangandala", "Massango", "Kiwaba Nzoji", "Cambundi-Catembo"],
    "Lunda Norte": ["Dundo", "Chitato", "Lucapa", "Cambulo", "Caungula", "Xá-Muteba", "Capenda-Camulemba"],
    "Lunda Sul": ["Saurimo", "Muconda", "Dala", "Cacolo"],
    "Moxico": ["Luena", "Moxico", "Léua", "Cameia", "Luchazes", "Bundas"],
    "Moxico Leste": ["Cazombo", "Alto Zambeze", "Lumbala", "Nana Candundo", "Lóvua"],
    "Bié": ["Kuito", "Andulo", "Camacupa", "Catabola", "Chinguar", "Chitembo", "Cuemba", "Cunhinga", "Nharea"],
    "Huambo": ["Huambo", "Caála", "Bailundo", "Catchiungo", "Ekunha", "Londuimbali", "Longonjo", "Mungo", "Tchicala-Tcholohanga", "Ucuma"],
    "Benguela": ["Benguela", "Lobito", "Catumbela", "Baía Farta", "Bocoio", "Balombo", "Caimbambo", "Cubal", "Ganda", "Chongoroi"],
    "Namibe": ["Moçâmedes", "Tômbwa", "Bibala", "Camucuio", "Virei"],
    "Huíla": ["Lubango", "Humpata", "Chibia", "Caconda", "Caluquembe", "Chicomba", "Chipindo", "Cuvango", "Jamba", "Matala", "Quilengues", "Quipungo", "Gambos", "Cacula"],
    "Cunene": ["Ondjiva", "Cuanhama", "Namacunde", "Ombadja", "Cahama", "Cuvelai", "Curoca"],
    "Cubango": ["Menongue", "Cuchi", "Cuangar", "Calai", "Dirico", "Mavinga", "Nancova", "Rivungo", "Longa"],
    "Cuando": ["Mavinga", "Rivungo", "Luiana", "Dirico", "Nancova"],
}

VALID_PROVINCES = set(PROVINCES)


def is_valid_province(name: str) -> bool:
    return (name or "").strip() in VALID_PROVINCES


def normalise_province(name: str) -> str:
    """Return the canonical province name, or '' if not recognised."""
    n = (name or "").strip()
    if n in VALID_PROVINCES:
        return n
    low = n.lower()
    for p in PROVINCES:
        if p.lower() == low:
            return p
    return ""
