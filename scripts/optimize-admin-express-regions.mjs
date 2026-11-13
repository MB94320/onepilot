import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';

const [inputPath,outputPath,metadataPath]=process.argv.slice(2);
if(!inputPath||!outputPath||!metadataPath)throw Error('Usage: node optimize-admin-express-regions.mjs <input.geojson> <output.json> <metadata.json>');

const sourceUrl='https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=LIMITES_ADMINISTRATIVES_EXPRESS.LATEST%3Aregion&OUTPUTFORMAT=application%2Fjson&SRSNAME=EPSG%3A4326';
const licenseUrl='https://www.etalab.gouv.fr/licence-ouverte-open-licence/';
const tolerance=0.05;
const precision=4;
const minimumPolygonArea=0.003;
const square=value=>value*value;
const distance=(a,b)=>square(a[0]-b[0])+square(a[1]-b[1]);
function radialSample(points,threshold){
 if(points.length<=2)return points;
 const sampled=[points[0]];let previous=points[0];
 for(let index=1;index<points.length-1;index++)if(distance(points[index],previous)>threshold){sampled.push(points[index]);previous=points[index];}
 sampled.push(points.at(-1));return sampled;
}
function simplifyRing(raw){
 const points=raw[0]?.[0]===raw.at(-1)?.[0]&&raw[0]?.[1]===raw.at(-1)?.[1]?raw.slice(0,-1):raw.slice();
 if(points.length<=4)return raw;
 const threshold=tolerance*tolerance;
 const sampled=radialSample([...points,points[0]],threshold).slice(0,-1);
 const selected=sampled.length>=3?sampled:[points[0],points[Math.floor(points.length/3)],points[Math.floor(points.length*2/3)]];
 const rounded=selected.map(([x,y])=>[Number(x.toFixed(precision)),Number(y.toFixed(precision))]);
 return [...rounded,rounded[0]];
}
const ringArea=ring=>Math.abs(ring.reduce((sum,point,index)=>{const next=ring[(index+1)%ring.length];return sum+point[0]*next[1]-next[0]*point[1];},0)/2);
const simplifyPolygon=polygon=>[simplifyRing(polygon[0])];
const geometryCoordinates=geometry=>{
 if(geometry.type==='Polygon')return simplifyPolygon(geometry.coordinates);
 const areas=geometry.coordinates.map(polygon=>ringArea(polygon[0]));
 const largest=Math.max(...areas);
 return geometry.coordinates.filter((polygon,index)=>areas[index]>=minimumPolygonArea||areas[index]===largest).map(simplifyPolygon);
};
const countPositions=value=>typeof value?.[0]==='number'?1:value.reduce((sum,item)=>sum+countPositions(item),0);

const sourceBytes=readFileSync(inputPath);
const source=JSON.parse(sourceBytes.toString('utf8'));
if(source.type!=='FeatureCollection'||!Array.isArray(source.features))throw Error('IGN_SOURCE_INVALID');
const features=source.features.map(feature=>{
 const code=String(feature.properties?.code_insee??'').trim();
 const name=String(feature.properties?.nom_officiel??'').trim();
 if(!/^\d{2}$/.test(code)||!name||!['Polygon','MultiPolygon'].includes(feature.geometry?.type))throw Error('IGN_REGION_INVALID');
 return {type:'Feature',properties:{code,nom:name},geometry:{type:feature.geometry.type,coordinates:geometryCoordinates(feature.geometry)}};
}).sort((a,b)=>a.properties.code.localeCompare(b.properties.code));
if(features.length!==18||new Set(features.map(feature=>feature.properties.code)).size!==18)throw Error('IGN_REGION_COVERAGE_INVALID');
const output={type:'FeatureCollection',source:{producer:'IGN',product:'ADMIN EXPRESS',layer:'LIMITES_ADMINISTRATIVES_EXPRESS.LATEST:region',sourceUrl,license:'Licence Ouverte 2.0',licenseUrl,retrievedAt:'2026-11-13',simplification:{algorithm:'radial-distance',toleranceDegrees:tolerance,coordinatePrecision:precision,minimumPolygonAreaSquareDegrees:minimumPolygonArea}},features};
const outputBytes=Buffer.from(JSON.stringify(output));
writeFileSync(outputPath,outputBytes);
const metadata={schemaVersion:1,producer:'IGN',product:'ADMIN EXPRESS',layer:'LIMITES_ADMINISTRATIVES_EXPRESS.LATEST:region',sourceUrl,license:'Licence Ouverte 2.0',licenseUrl,retrievedAt:'2026-11-13',crs:'EPSG:4326',featureCount:features.length,sourceBytes:sourceBytes.length,optimizedBytes:outputBytes.length,sourcePositions:source.features.reduce((sum,feature)=>sum+countPositions(feature.geometry.coordinates),0),optimizedPositions:features.reduce((sum,feature)=>sum+countPositions(feature.geometry.coordinates),0),sourceSha256:createHash('sha256').update(sourceBytes).digest('hex'),optimizedSha256:createHash('sha256').update(outputBytes).digest('hex'),simplification:output.source.simplification};
writeFileSync(metadataPath,Buffer.from(JSON.stringify(metadata,null,2)+'\n'));
console.log(JSON.stringify(metadata,null,2));
