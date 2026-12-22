// Run by osascript. Reads any photo macOS can open, turns it the way its
// orientation tag says, and writes plain sRGB pixels with no metadata.
/* global ObjC, $ */
ObjC.import('Foundation');
ObjC.import('ImageIO');
ObjC.import('CoreGraphics');

// eslint-disable-next-line no-unused-vars
function run([from, to, longest]) {
  const source = $.CGImageSourceCreateWithURL($.NSURL.fileURLWithPath(from), $());
  const about = ObjC.deepUnwrap(ObjC.castRefToObject($.CGImageSourceCopyPropertiesAtIndex(source, 0, $())));
  const long = Math.max(about.PixelWidth, about.PixelHeight);
  if (!(long > 0) || about.PixelWidth * about.PixelHeight > 2e8) throw new Error('unreadable');
  const image = $.CGImageSourceCreateThumbnailAtIndex(source, 0, $({
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: longest ? Math.min(long, Number(longest)) : long,
  }));
  const w = Number($.CGImageGetWidth(image));
  const h = Number($.CGImageGetHeight(image));
  if (!(w > 0 && h > 0)) throw new Error('unreadable');
  const space = $.CGColorSpaceCreateWithName($.kCGColorSpaceSRGB);
  const page = $.CGBitmapContextCreate($(), w, h, 8, 0, space, 5); // opaque RGB
  const all = $.CGRectMake(0, 0, w, h);
  $.CGContextSetRGBFillColor(page, 1, 1, 1, 1);
  $.CGContextFillRect(page, all);
  $.CGContextDrawImage(page, all, image);
  const file = $.CGImageDestinationCreateWithURL($.NSURL.fileURLWithPath(to), $('public.png'), 1, $());
  $.CGImageDestinationAddImage(file, $.CGBitmapContextCreateImage(page), $());
  if (!$.CGImageDestinationFinalize(file)) throw new Error('unwritable');
  return JSON.stringify({ w, h, tagged: Number(about.Orientation || 1) > 1 });
}
