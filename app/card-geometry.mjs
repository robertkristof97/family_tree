// Shared vector silhouettes: CSS/DOM and PDF use the same fixed connector envelope.
export const CARD_W=244,CARD_H=150;
export const SHAPE_PATHS=Object.freeze({
 rounded:'M 12 1 H 232 Q 243 1 243 12 V 138 Q 243 149 232 149 H 12 Q 1 149 1 138 V 12 Q 1 1 12 1 Z',
 capsule:'M 38 1 H 206 Q 243 1 243 38 V 112 Q 243 149 206 149 H 38 Q 1 149 1 112 V 38 Q 1 1 38 1 Z',
 shield:'M 47 12 C 75 10 101 1 122 1 C 143 1 169 10 197 12 L 197 89 C 197 112 164 138 122 149 C 80 138 47 112 47 89 Z',
 bevel:'M 14 1 H 230 L 243 14 V 136 L 230 149 H 14 L 1 136 V 14 Z'
});
export const normalizedShape=value=>Object.hasOwn(SHAPE_PATHS,value)?value:'rounded';
export const shapePath=value=>SHAPE_PATHS[normalizedShape(value)];
export function cardFrameSvg(shape='rounded'){return `<svg class="node-shape" viewBox="0 0 244 150" aria-hidden="true" focusable="false"><g class="shield-stubs"></g><path data-card-outline d="${shapePath(shape)}"></path><path class="shield-port" style="stroke:transparent" d="M 122 0 V 1"></path></svg>`;}

export const CARD_STATUS_LABELS=Object.freeze({reported:'Rodzina',verified:'Potwierdzone',confirmed:'Potwierdzone',inferred:'Wniosek',tentative:'Niepewne',unknown:'Nieustalone',candidate:'Kandydat'});

