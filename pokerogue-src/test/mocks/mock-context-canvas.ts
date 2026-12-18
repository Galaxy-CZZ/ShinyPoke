/**
 * A minimal stub object to mock HTMLCanvasElement
 */
export const mockCanvas: any = {
  width: 0,
  getContext() {
    return mockContext;
  },
};
/**
 * A minimal stub object to mock CanvasRenderingContext2D
 */
export const mockContext: any = {
  font: "",
  measureText: (text: string) => ({ width: Array.from(text).length * 8 }),
  save: () => {},
  scale: () => {},
  clearRect: () => {},
  fillRect: () => {},
  fillText: () => {},
  getImageData: (_x: number, _y: number, width: number, height: number) => ({
    width, height, data: new Uint8ClampedArray(width * height * 4),
  }),
  putImageData: () => {},
  canvas: mockCanvas,
  restore: () => {},
};
