export const GENDERS={unknown:'Nieustalona',male:'Mężczyzna',female:'Kobieta',other:'Inna / niebinarna'};
export const genderOf=p=>typeof p?.gender==='string'&&Object.hasOwn(GENDERS,p.gender)?p.gender:'unknown';
export function gendered(p,male,female,neutral){return genderOf(p)==='male'?male:genderOf(p)==='female'?female:neutral;}
export const suggestedParentRole=p=>genderOf(p)==='male'?'father':genderOf(p)==='female'?'mother':'unknown';
export const genderFromRole=role=>role==='father'?'male':role==='mother'?'female':'unknown';
