const { createCanvas, loadImage } = require('canvas');
const sharp = require('sharp');
const htmlparser2 = require('htmlparser2');
const QRCode = require('qrcode');
const { wrapLines } = require('./wrapping.js');

function drawText(ctx, x, y, text, options = {}) {
    options.scale ||= 1;
    if (options.scale > 1) options.newline = true;

    ctx.font = [
        options.italic ? 'italic' : '',
        options.bold ? 'bold' : '',
        ctx.font_size * options.scale + 'px',
        options.monospace ? 'monospace' : 'sans-serif',
    ].join(' ');

    const color = options.invert ? '#fff' : '#000';

    const measurements = ctx.measureText('');
    const line_height = measurements.emHeightAscent + measurements.emHeightDescent;

    const lines = wrapLines(ctx, x, text);

    if (!lines.length) return [x, y];

    y += line_height;
    let line;
    let width;
    for (i in lines) {
        if (i > 0) {
            x = 0;
            y += line_height;
        };
        line = lines[i];

        width = ctx.measureText(line).width;

        if (options.invert) {
            ctx.fillStyle = '#000';
            ctx.fillRect(x, y + measurements.emHeightDescent, width, -line_height);
        } else if (options.outline) {
            ctx.strokeStyle = '#000';
            ctx.strokeRect(x, y + measurements.emHeightDescent, width, -line_height);
        }

        ctx.fillStyle = color;
        ctx.fillText(line, x, y);

        if (options.strike) ctx.fillRect(x, y - measurements.emHeightAscent / 3, width, 2);
        if (options.underline) ctx.fillRect(x, y, width, 2);
    }

    if (options.newline) {
        x = 0;
    } else {
        x += width;
        y -= line_height;
    }

    return [x, y]
}


function newline(ctx, x, y, safe = false) {
    if (x > 0) {
        [x, y] = drawText(ctx, x, y, '', {newline: true});
    }
    if (safe && y > 0) { // for rending elements that may otherwise cutoff preceding text
        y += ctx.measureText('').emHeightDescent;
    }
    return [x, y];
}

async function drawQRCode(ctx, x, y, data) {
    const canvas = createCanvas(1, 1);
    await QRCode.toCanvas(canvas, data);
    const [dx, dy] = resize(ctx.canvas.width, canvas.width, canvas.height);
    [x, y] = newline(ctx, x, y, true);
    ctx.drawImage(canvas, x, y, dx, dy);
    return [0, y + dy];
}

async function drawImage(config, ctx, x, y, src) {
    const url = new URL(src);
    if (url.protocol != 'https:' && url.protocol != 'data:') return [x, y];

    const headers = {
        'User-Agent': config.user_agent,
        'Accept': 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/tiff,image/svg+xml'
    };

    // sharp supports more formats, so we have it convert images
    const buf = await fetch(url.href, {headers}).then(r=>r.arrayBuffer());
    const png = sharp(buf).png();
    const image = await loadImage(await png.toBuffer());

    const [dx, dy] = resize(ctx.canvas.width, image.width, image.height);
    [x, y] = newline(ctx, x, y, true);
    ctx.drawImage(image, x, y, dx, dy);

    return [0, y + dy];
}

function drawMeter(ctx, x, y, value = 1, min = 0, max = 1) {
    const measurements = ctx.measureText(' ');
    const line_height = measurements.emHeightAscent + measurements.emHeightDescent;
    const half_height = line_height / 2;
    const width = 100;

    if (x + width > ctx.canvas.width) {
        x = measurements.width;
        y += line_height;
    }

    ctx.strokeStyle = '#000';
    ctx.strokeRect(x, y + half_height, width, half_height);

    const percent = Math.min(Math.max((value - min) / (max - min), 0), 1);
    ctx.fillRect(x, y + half_height, width * percent, half_height);

    return [x + width, y];
}

function resize(max_width, width, height) {
    const initial_width = width;

    // resize to fit on the paper
    width = Math.min(width, max_width);
    const scale = width / initial_width;
    height = Math.round(height * scale);

    return [width, height]
}

async function drawHTML(config, ctx, x = 0, y = 0, element, options) {
    options = structuredClone(options);
    
    if (element.type == 'text') {
        const lines = element.data.split('\n');
        lines.forEach((line, i) => {
            [x, y] = drawText(ctx, x, y, line, {...options, newline: i != lines.length - 1});
        });
        return [x, y];
    }

    const attr = element.attribs;
    switch (element.name) {
        case 'strong':
        case 'b':
            options.bold = true;
            break;
        case 'em':
        case 'i':
            options.italic = true;
            break;
        case 'u':
            options.underline = true;
            break;
        case 'strike':
        case 's':
        case 'del':
            options.strike = true;
            break;
        case 'font': // instead of attempting to apply a font color, we just switch to white-on-black
            if (attr.color) options.invert = true;
            break;
        case 'mark':
            options.invert = true;
            break;
        case 'code':
            options.outline = true;
        case 'pre':
        case 'samp':
        case 'xmp':
            options.monospace = true;
            break;
        case 'a':
            [x, y] = await drawQRCode(ctx, x, y, attr.href);
            break;
        case 'hr':
            y += ctx.measureText('').emHeightDescent;
            ctx.fillRect(0, y, ctx.canvas.width, 2);
            break;
        case 'br':
            [x, y] = newline(ctx, x, y);
            break;
        case 'li':
            [x, y] = drawText(ctx, x, y, '• ');
            break;
        case 'h1':
            options.scale = 2;
            break;
        case 'h2':
            options.scale = 1.5;
            break;
        case 'h3':
        case 'big':
            options.scale = 1.25;
            break;
        case 'small':
            options.scale = 0.75;
            break;
        case 'img':
            try {
                [x, y] = await drawImage(config, ctx, x, y, attr.src);
            } catch {
                [x, y] = await drawQRCode(ctx, x, y, attr.src);
            }
            break;
        case 'video':
        case 'audio':
        case 'embed':
            [x, y] = await drawQRCode(ctx, x, y, attr.src);
            break;
        case 'object':
            [x, y] = await drawQRCode(ctx, x, y, attr.data);
            break;
        case 'meter':
        case 'progress':
            [x, y] = drawMeter(ctx, x, y, attr.value, attr.min, attr.max);
            break;
    }

    const children = Array.from(element.children);
    for (let child of children) {
        [x, y] = await drawHTML(config, ctx, x, y, child, options);
    }

    return [x, y];
}

async function drawMessage(config, ctx, x, y, message) {
    const title = message.title ?? message.app;
    if (title) {
        [x, y] = drawText(ctx, x, y, title, {bold: true, newline: true});

        y += ctx.measureText('').emHeightDescent;
        ctx.fillRect(0, y, ctx.canvas.width, 2);
        y += 2;
    }

    const body = message.message;
    if (message.html == 1) {
        const dom = htmlparser2.parseDocument(body);
        [x, y] = await drawHTML(config, ctx, x, y, dom, {});
    } else {
        [x, y] = drawText(ctx, x, y, body, {
            monospace: message.monospace == 1,
        });
    }

    if (message.url) {
        [x, y] = await drawQRCode(ctx, x, y, message.url);
        [x, y] = drawText(ctx, x, y, message.url_title || message.url);
    }

    [x, y] = newline(ctx, x, y, true);

    return [x, y]
}

module.exports = {drawMessage};