from django.core.exceptions import ValidationError
from PIL import Image

ALLOWED_IMAGE_EXTENSIONS = ('.png', '.jpg', '.jpeg', '.webp', '.ico', '.svg')
ALLOWED_FAVICON_EXTENSIONS = ('.png', '.ico', '.svg', '.webp')
MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024       # 2 MB
MAX_FAVICON_SIZE_BYTES = 512 * 1024         # 512 KB
MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024     # 2 MB


def _validate_image_file(file_obj, allowed_exts, max_bytes, label):
    if not file_obj:
        return file_obj

    name = getattr(file_obj, 'name', '') or ''
    lower_name = name.lower()
    if not any(lower_name.endswith(ext) for ext in allowed_exts):
        raise ValidationError(
            f'{label} must be one of: {", ".join(allowed_exts)}.'
        )

    if file_obj.size > max_bytes:
        max_kb = max_bytes // 1024
        limit_str = f'{max_kb // 1024} MB' if max_kb >= 1024 else f'{max_kb} KB'
        raise ValidationError(f'{label} must not exceed {limit_str}.')

    # Verify raster image integrity with Pillow (skip SVG/ICO which Pillow may not decode)
    if lower_name.endswith(('.png', '.jpg', '.jpeg', '.webp')):
        try:
            pos = file_obj.tell()
        except Exception:
            pos = 0
        try:
            img = Image.open(file_obj)
            img.verify()
        except Exception:
            raise ValidationError(f'{label} is not a valid or readable image file.')
        finally:
            try:
                file_obj.seek(pos)
            except Exception:
                pass

    return file_obj


def validate_store_logo(file_obj):
    return _validate_image_file(
        file_obj,
        allowed_exts=('.png', '.jpg', '.jpeg', '.webp', '.svg'),
        max_bytes=MAX_LOGO_SIZE_BYTES,
        label='Store logo',
    )


def validate_store_favicon(file_obj):
    return _validate_image_file(
        file_obj,
        allowed_exts=ALLOWED_FAVICON_EXTENSIONS,
        max_bytes=MAX_FAVICON_SIZE_BYTES,
        label='Store favicon',
    )


def validate_admin_avatar(file_obj):
    return _validate_image_file(
        file_obj,
        allowed_exts=('.png', '.jpg', '.jpeg', '.webp'),
        max_bytes=MAX_AVATAR_SIZE_BYTES,
        label='Profile image',
    )
