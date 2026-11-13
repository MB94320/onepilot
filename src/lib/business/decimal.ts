/** Shared exact decimal arithmetic. BigInt stays internal; public amounts are decimal strings. */
export type DecimalValue={coefficient:bigint;scale:number};
export type DecimalRounding='HALF_UP'|'HALF_EVEN';
export function readDecimal(value:unknown):DecimalValue|null{
 if(typeof value!=='string'||value.length>80||!/^[-+]?\d{1,30}(?:\.\d{1,24})?$/.test(value))return null;
 const negative=value.startsWith('-'),[whole,fraction='']=value.replace(/^[-+]/,'').split('.');
 return {coefficient:BigInt(whole+fraction)*(negative?-BigInt(1):BigInt(1)),scale:fraction.length};
}
export function roundDecimalRatio(numerator:bigint,denominator:bigint,rounding:DecimalRounding){
 if(denominator<=BigInt(0))throw Error('MONEY_INVALID_DENOMINATOR');
 const sign=numerator<BigInt(0)?-BigInt(1):BigInt(1),absolute=numerator<BigInt(0)?-numerator:numerator,q=absolute/denominator,r=absolute%denominator;
 return sign*(q+(r*BigInt(2)>denominator||r*BigInt(2)===denominator&&(rounding==='HALF_UP'||q%BigInt(2)!==BigInt(0))?BigInt(1):BigInt(0)));
}
export function decimalString(coefficient:bigint,scale:number){
 if(!Number.isInteger(scale)||scale<0||scale>24)throw Error('MONEY_INVALID_SCALE');
 const negative=coefficient<BigInt(0),value=(negative?-coefficient:coefficient).toString().padStart(scale+1,'0');
 return (negative?'-':'')+(scale?value.slice(0,-scale)+'.'+value.slice(-scale):value);
}
export function multiplyDecimal(left:string,right:string,scale:number,rounding:DecimalRounding){
 const a=readDecimal(left),b=readDecimal(right);if(!a||!b)throw Error('MONEY_INVALID_DECIMAL');
 return decimalString(roundDecimalRatio(a.coefficient*b.coefficient*BigInt(10)**BigInt(scale),BigInt(10)**BigInt(a.scale+b.scale),rounding),scale);
}
