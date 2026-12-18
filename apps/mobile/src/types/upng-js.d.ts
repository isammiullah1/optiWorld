declare module 'upng-js' {
  type DecodedPng = {
    width: number;
    height: number;
  };

  const UPNG: {
    decode(buffer: ArrayBuffer): DecodedPng;
    toRGBA8(image: DecodedPng): ArrayBuffer[];
    encode(buffers: ArrayBuffer[], width: number, height: number, colors?: number): ArrayBuffer;
  };

  export default UPNG;
}
