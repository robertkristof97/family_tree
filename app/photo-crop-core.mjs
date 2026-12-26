const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const isPhotoData=value=>typeof value==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
export function cropGeometry(width,height,state={}){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Nieprawidłowy rozmiar zdjęcia.');
 const zoom=clamp(Number(state.zoom)||1,1,8),side=Math.min(width,height)/zoom,cx=Number.isFinite(state.cx)?state.cx:.5,cy=Number.isFinite(state.cy)?state.cy:.5,x=clamp(cx*width-side/2,0,width-side),y=clamp(cy*height-side/2,0,height-side);
 return {x,y,side,state:{version:1,cx:(x+side/2)/width,cy:(y+side/2)/height,zoom}};
}
export function panCrop(width,height,state,dx,dy,viewport){const g=cropGeometry(width,height,state);return cropGeometry(width,height,{...g.state,cx:g.state.cx-dx/Math.max(1,viewport)*g.side/width,cy:g.state.cy-dy/Math.max(1,viewport)*g.side/height}).state;}
export function validatePhotoEdit(person){
 if(person.photoSource!==undefined&&person.photoSource!==''&&(!isPhotoData(person.photoSource)||person.photoSource.length>256*1024))throw Error('Nieprawidłowe lub zbyt duże źródło portretu.');
 const c=person.photoCrop;if(c!==undefined&&c!==null){if(!c||Array.isArray(c)||c.version!==1||Object.keys(c).some(k=>!['version','cx','cy','zoom'].includes(k))||!Number.isFinite(c.cx)||!Number.isFinite(c.cy)||!Number.isFinite(c.zoom)||c.cx<0||c.cx>1||c.cy<0||c.cy>1||c.zoom<1||c.zoom>8||!isPhotoData(person.photoSource))throw Error('Nieprawidłowy kadr portretu.');}
}
