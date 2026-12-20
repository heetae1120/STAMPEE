import sharp from 'sharp';
import {sanitize} from './compliance/evidence.mjs';
import {requireThat} from './validation.mjs';

export async function thumbnail(file){
  const bytes=await sanitize(file);
  for(const width of [800,560,360,240]){
    const jpeg=await sharp(bytes).resize({width,height:width,fit:'inside',withoutEnlargement:true})
      .jpeg({quality:78,mozjpeg:true}).toBuffer();
    if(jpeg.length<=30*1024)return 'data:image/jpeg;base64,'+jpeg.toString('base64');
  }
  requireThat(false,'사진을 줄여서 다시 올려 주세요.',413,'SIZE');
}
