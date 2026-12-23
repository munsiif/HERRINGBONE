"""
HERRINGBONE Report Export Service (CSV, XLSX, PDF).

Generates branded, downloadable business intelligence reports directly from
live backend analytics aggregations.
"""

import csv
import io
import zipfile
from datetime import datetime
from xml.sax.saxutils import escape as xml_escape

from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from . import report_service as rs

# Brand palette
NAVY_HEX = '#142B49'
GOLD_HEX = '#C5A77B'
CREAM_HEX = '#FAF6F0'
BORDER_HEX = '#E2D9CC'
TEXT_HEX = '#2A2520'
MUTED_HEX = '#6B6257'

NAVY = colors.HexColor(NAVY_HEX)
GOLD = colors.HexColor(GOLD_HEX)
CREAM = colors.HexColor(CREAM_HEX)
BORDER = colors.HexColor(BORDER_HEX)
TEXT = colors.HexColor(TEXT_HEX)
MUTED = colors.HexColor(MUTED_HEX)

VALID_EXPORT_REPORTS = {
    'sales',
    'products',
    'customers',
    'orders',
    'inventory',
    'financial',
    'coupons',
}

VALID_EXPORT_FORMATS = {'csv', 'xlsx', 'pdf'}

MAX_EXPORT_ROWS = 2500


def _fmt_inr(val):
    return f'INR {val}'


def build_export_payload(report_type, period, filters, params, request=None):
    """Returns dict with title, period_label, generated_at, summary_rows, columns, rows."""
    generated_at = timezone.localtime(timezone.now()).strftime('%d %b %Y, %H:%M %Z')
    period_label = f"{period['label']} ({period['start_date'].isoformat()} to {period['end_date'].isoformat()})"

    if report_type == 'sales':
        data, err = rs.build_sales_report(period, filters, params)
        if err:
            return None, err
        s = data['summary']
        return {
            'title': 'Sales Analytics Report',
            'period_label': period_label,
            'generated_at': generated_at,
            'summary': [
                ('Gross Sales', _fmt_inr(s['gross_sales'])),
                ('Net Sales', _fmt_inr(s['net_sales'])),
                ('Discounts Applied', _fmt_inr(s['discounts'])),
                ('Refunds', _fmt_inr(s['refunds'])),
                ('Successful Orders', s['successful_orders']),
                ('Eligible Orders', s['eligible_orders']),
                ('Average Order Value', _fmt_inr(s['average_order_value'])),
                ('Sales Growth (%)', f"{s['growth_pct']}%" if s['growth_pct'] is not None else 'N/A'),
            ],
            'columns': ['Date / Period', 'Gross Sales (INR)', 'Net Sales (INR)', 'Discounts (INR)', 'Refunds (INR)', 'Eligible Orders', 'Paid Orders', 'AOV (INR)'],
            'rows': [
                [
                    r['label'],
                    f"{r['gross_sales']:.2f}",
                    f"{r['net_sales']:.2f}",
                    f"{r['discounts']:.2f}",
                    f"{r['refunds']:.2f}",
                    r['orders'],
                    r['paid_orders'],
                    f"{r['aov']:.2f}",
                ]
                for r in data['series'][:MAX_EXPORT_ROWS]
            ],
        }, None

    if report_type == 'products':
        data, err = rs.build_products_report(period, filters, params, request=request)
        if err:
            return None, err
        s = data['summary']
        return {
            'title': 'Product Performance Report',
            'period_label': period_label,
            'generated_at': generated_at,
            'summary': [
                ('Total Catalog Products', s['total_products']),
                ('Products With Sales', s['products_with_sales']),
                ('Products With No Sales', s['products_no_sales']),
                ('Declining Products', s['products_declining']),
                ('Total Units Sold', s['total_units_sold']),
                ('Total Product Revenue', _fmt_inr(s['total_product_revenue'])),
            ],
            'columns': ['Product', 'Category', 'Units Sold', 'Prev Units', 'Revenue (INR)', 'Avg Price (INR)', 'Orders', 'Status'],
            'rows': [
                [
                    r['name'],
                    r['category'],
                    r['units_sold'],
                    r['previous_units_sold'],
                    r['revenue'],
                    r['avg_selling_price'],
                    r['order_count'],
                    'Declining' if r['is_declining'] else ('No Sales' if r['units_sold'] == 0 else 'Active'),
                ]
                for r in data['all_rows'][:MAX_EXPORT_ROWS]
            ],
        }, None

    if report_type == 'customers':
        data, err = rs.build_customers_report(period, filters, params)
        if err:
            return None, err
        s = data['summary']
        return {
            'title': 'Customer Analytics Report',
            'period_label': period_label,
            'generated_at': generated_at,
            'summary': [
                ('Total Registered Customers', s['total_customers']),
                ('New Customers (Period)', s['new_customers']),
                ('Returning Customers', s['returning_customers']),
                ('High-Value Customers', s['high_value_customers']),
                ('Inactive Customers', s['inactive_customers']),
                ('Repeat Purchase Rate', f"{s['repeat_purchase_rate']}%"),
                ('Avg Order Frequency', s['avg_order_frequency']),
                ('Avg Customer Order Value', _fmt_inr(s['avg_customer_order_value'])),
            ],
            'columns': ['Customer Name', 'Email', 'Joined', 'Lifetime Orders', 'Paid Orders', 'Lifetime Spend (INR)', 'Avg Order Value (INR)', 'Segments'],
            'rows': [
                [
                    r['name'],
                    r['email'],
                    r['date_joined'][:10],
                    r['lifetime_orders'],
                    r['paid_orders'],
                    r['lifetime_spend'],
                    r['avg_order_value'],
                    ', '.join(r['segments']) or 'standard',
                ]
                for r in data['all_rows'][:MAX_EXPORT_ROWS]
            ],
        }, None

    if report_type == 'orders':
        data, err = rs.build_orders_report(period, filters, params)
        if err:
            return None, err
        s = data['summary']
        export_orders = list(data['export_qs'][:MAX_EXPORT_ROWS])
        return {
            'title': 'Order Operations Report',
            'period_label': period_label,
            'generated_at': generated_at,
            'summary': [
                ('Total Orders', s['total_orders']),
                ('Confirmed / Processing', s['confirmed_orders']),
                ('Shipped', s['shipped_orders']),
                ('Delivered', s['delivered_orders']),
                ('Cancelled', s['cancelled_orders']),
                ('Return Requests', s['return_requests']),
                ('Completed Returns', s['completed_returns']),
                ('Cancellation Rate', f"{s['cancellation_rate']}%"),
                ('Return Rate', f"{s['return_rate']}%"),
            ],
            'columns': ['Order #', 'Date', 'Customer', 'Status', 'Payment Method', 'Payment Status', 'Return Status', 'Total (INR)'],
            'rows': [
                [
                    o.order_number,
                    o.created_at.strftime('%Y-%m-%d'),
                    f'{o.user.first_name} {o.user.last_name}'.strip() or o.shipping_full_name or o.user.email,
                    o.status,
                    o.payment_method,
                    o.payment_status,
                    o.return_status,
                    rs.quantize_money(o.total_amount),
                ]
                for o in export_orders
            ],
        }, None

    if report_type == 'inventory':
        data, err = rs.build_inventory_report(period, filters, params)
        if err:
            return None, err
        s = data['summary']
        ser = data['serialize_variant']
        export_vars = [ser(v) for v in data['export_qs'][:MAX_EXPORT_ROWS]]
        return {
            'title': 'Inventory & Valuation Report',
            'period_label': period_label,
            'generated_at': generated_at,
            'summary': [
                ('Active SKUs', s['total_skus']),
                ('Total Inventory Units', s['total_units']),
                ('Reserved Units', s['total_reserved_units']),
                ('Total Inventory Value', _fmt_inr(s['total_inventory_value'])),
                ('Low-Stock SKUs', s['low_stock_count']),
                ('Out-of-Stock SKUs', s['out_of_stock_count']),
                ('Overstocked SKUs', s['overstocked_count']),
                ('Restock Required', s['restock_needed_count']),
            ],
            'columns': ['SKU', 'Product', 'Variant', 'Category', 'Stock', 'Reserved', 'Threshold', 'Unit Price (INR)', 'Value (INR)', 'Status'],
            'rows': [
                [
                    r['sku'],
                    r['product_name'],
                    r['variant'],
                    r['category'],
                    r['stock_quantity'],
                    r['reserved_quantity'],
                    r['low_stock_threshold'],
                    r['unit_price'],
                    r['stock_value'],
                    r['status'],
                ]
                for r in export_vars
            ],
        }, None

    if report_type == 'financial':
        data = rs.build_financial_report(period, filters)
        s = data['summary']
        return {
            'title': 'Revenue & Financial Report',
            'period_label': period_label,
            'generated_at': generated_at,
            'summary': [
                ('Gross Product Subtotal', _fmt_inr(s['gross_product_sales'])),
                ('Discounts Applied', _fmt_inr(s['discounts_applied'])),
                ('Shipping Revenue', _fmt_inr(s['shipping_revenue'])),
                ('Tax Collected (GST)', _fmt_inr(s['tax_collected'])),
                ('Gross Sales', _fmt_inr(s['gross_sales'])),
                ('Cash Collected (Paid)', _fmt_inr(s['cash_collected'])),
                ('Net Sales', _fmt_inr(s['net_sales'])),
                ('Refunds Completed', _fmt_inr(s['refunds_completed'])),
                ('Refunds Pending', _fmt_inr(s['refunds_pending'])),
                ('Return Adjustments (Ref)', _fmt_inr(s['return_adjusted_amount'])),
                ('Profit Status', 'Requires product COGS data'),
            ],
            'columns': ['Payment Method', 'Orders', 'Gross Sales (INR)', 'Cash Collected (INR)', 'Refunded (INR)', 'Net Sales (INR)'],
            'rows': [
                [
                    r['label'],
                    r['orders'],
                    r['gross_sales'],
                    r['cash_collected'],
                    r['refunded'],
                    r['net_sales'],
                ]
                for r in data['payment_breakdown']
            ],
        }, None

    if report_type == 'coupons':
        data = rs.build_coupons_report(period, filters, params)
        s = data['summary']
        return {
            'title': 'Coupon & Discount Report',
            'period_label': period_label,
            'generated_at': generated_at,
            'summary': [
                ('Total Coupons Created', s['total_coupons_created']),
                ('Total Usage (Period)', s['total_coupon_usage']),
                ('Total Discount Value', _fmt_inr(s['total_discount_value'])),
                ('Associated Revenue', _fmt_inr(s['associated_revenue'])),
                ('Coupon Order Share', f"{s['coupon_order_share_pct']}%"),
            ],
            'columns': ['Code', 'Name', 'Type', 'Value', 'Status', 'Period Usage', 'Lifetime Usage', 'Total Discount (INR)', 'Associated Revenue (INR)'],
            'rows': [
                [
                    r['code'],
                    r['name'],
                    r['discount_type'],
                    r['discount_value'],
                    r['status'],
                    r['period_usage_count'],
                    r['lifetime_used_count'],
                    r['total_discount'],
                    r['associated_revenue'],
                ]
                for r in data['all_rows'][:MAX_EXPORT_ROWS]
            ],
        }, None

    return None, f'Unsupported export report type "{report_type}".'


# ---------------------------------------------------------------------------
# CSV Renderer
# ---------------------------------------------------------------------------

def render_csv(payload):
    buf = io.StringIO()
    buf.write('\ufeff')  # UTF-8 BOM for Microsoft Excel
    writer = csv.writer(buf)
    writer.writerow(['HERRINGBONE — PREMIUM MENSWEAR ANALYTICS'])
    writer.writerow([payload['title']])
    writer.writerow(['Reporting Period', payload['period_label']])
    writer.writerow(['Generated At', payload['generated_at']])
    writer.writerow([])
    writer.writerow(['SUMMARY METRIC', 'VALUE'])
    for k, v in payload['summary']:
        writer.writerow([k, v])
    writer.writerow([])
    writer.writerow(payload['columns'])
    for row in payload['rows']:
        writer.writerow(row)
    return buf.getvalue().encode('utf-8')


# ---------------------------------------------------------------------------
# XLSX Renderer (Zero-dependency standards-compliant OOXML)
# ---------------------------------------------------------------------------

def _col_letter(idx):
    """1-based column index -> Excel column letter (1 -> A, 27 -> AA)."""
    res = ''
    while idx > 0:
        idx, rem = divmod(idx - 1, 26)
        res = chr(65 + rem) + res
    return res


def _xlsx_cell(col_idx, row_idx, value, style_idx=0):
    ref = f'{_col_letter(col_idx)}{row_idx}'
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return f'<c r="{ref}" s="{style_idx}" t="n"><v>{value}</v></c>'
    text = xml_escape(str(value if value is not None else ''))
    return f'<c r="{ref}" s="{style_idx}" t="inlineStr"><is><t xml:space="preserve">{text}</t></is></c>'


def render_xlsx(payload):
    rows_xml = []
    r = 1

    # Brand Title Row (style 1 = Navy fill, white bold)
    rows_xml.append(
        f'<row r="{r}" ht="26" customHeight="1">'
        + _xlsx_cell(1, r, 'HERRINGBONE — PREMIUM MENSWEAR ANALYTICS', style_idx=1)
        + '</row>'
    )
    r += 1
    rows_xml.append(
        f'<row r="{r}" ht="20" customHeight="1">'
        + _xlsx_cell(1, r, payload['title'], style_idx=2)
        + '</row>'
    )
    r += 1
    rows_xml.append(
        f'<row r="{r}">'
        + _xlsx_cell(1, r, 'Reporting Period', style_idx=3)
        + _xlsx_cell(2, r, payload['period_label'], style_idx=0)
        + '</row>'
    )
    r += 1
    rows_xml.append(
        f'<row r="{r}">'
        + _xlsx_cell(1, r, 'Generated At', style_idx=3)
        + _xlsx_cell(2, r, payload['generated_at'], style_idx=0)
        + '</row>'
    )
    r += 2  # Blank separator row

    # Summary Table
    rows_xml.append(
        f'<row r="{r}" ht="18" customHeight="1">'
        + _xlsx_cell(1, r, 'SUMMARY METRIC', style_idx=4)
        + _xlsx_cell(2, r, 'VALUE', style_idx=4)
        + '</row>'
    )
    r += 1
    for k, v in payload['summary']:
        rows_xml.append(
            f'<row r="{r}">'
            + _xlsx_cell(1, r, k, style_idx=0)
            + _xlsx_cell(2, r, v, style_idx=3)
            + '</row>'
        )
        r += 1

    r += 1  # Blank separator row

    # Data Table Header
    header_cells = ''.join(
        _xlsx_cell(ci, r, col, style_idx=4)
        for ci, col in enumerate(payload['columns'], start=1)
    )
    rows_xml.append(f'<row r="{r}" ht="20" customHeight="1">{header_cells}</row>')
    r += 1

    # Data Rows
    for data_row in payload['rows']:
        cells = ''.join(
            _xlsx_cell(ci, r, val, style_idx=0)
            for ci, val in enumerate(data_row, start=1)
        )
        rows_xml.append(f'<row r="{r}">{cells}</row>')
        r += 1

    num_cols = max(2, len(payload['columns']))
    cols_xml = '<cols>' + ''.join(
        f'<col min="{i}" max="{i}" width="{28 if i == 1 else (24 if i == 2 else 18)}" customWidth="1"/>'
        for i in range(1, num_cols + 1)
    ) + '</cols>'

    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'{cols_xml}'
        '<sheetData>'
        + ''.join(rows_xml)
        + '</sheetData>'
        '</worksheet>'
    )

    styles_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<fonts count="4">'
        '<font><sz val="10"/><color rgb="FF2A2520"/><name val="Calibri"/></font>'
        '<font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Georgia"/></font>'
        '<font><b/><sz val="11"/><color rgb="FF142B49"/><name val="Georgia"/></font>'
        '<font><b/><sz val="10"/><color rgb="FF142B49"/><name val="Calibri"/></font>'
        '</fonts>'
        '<fills count="4">'
        '<fill><patternFill patternType="none"/></fill>'
        '<fill><patternFill patternType="gray125"/></fill>'
        '<fill><patternFill patternType="solid"><fgColor rgb="FF142B49"/></patternFill></fill>'
        '<fill><patternFill patternType="solid"><fgColor rgb="FFF5EFE6"/></patternFill></fill>'
        '</fills>'
        '<borders count="2">'
        '<border><left/><right/><top/><bottom/><diagonal/></border>'
        '<border><bottom style="thin"><color rgb="FFD3C9BA"/></bottom></border>'
        '</borders>'
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        '<cellXfs count="5">'
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>'  # 0: regular
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"/>'  # 1: brand banner
        '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"/>'  # 2: report title
        '<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0"/>'  # 3: bold label
        '<xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0"/>'  # 4: table header
        '</cellXfs>'
        '</styleSheet>'
    )

    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        '</Types>'
    )

    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        '</Relationships>'
    )

    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="HERRINGBONE Report" sheetId="1" r:id="rId1"/></sheets>'
        '</workbook>'
    )

    wb_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        '</Relationships>'
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr('[Content_Types].xml', content_types)
        zf.writestr('_rels/.rels', root_rels)
        zf.writestr('xl/workbook.xml', workbook_xml)
        zf.writestr('xl/_rels/workbook.xml.rels', wb_rels)
        zf.writestr('xl/styles.xml', styles_xml)
        zf.writestr('xl/worksheets/sheet1.xml', sheet_xml)
    return buf.getvalue()


# ---------------------------------------------------------------------------
# PDF Renderer (ReportLab)
# ---------------------------------------------------------------------------

def render_pdf(payload):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"HERRINGBONE — {payload['title']}",
    )

    styles = getSampleStyleSheet()
    brand_style = ParagraphStyle(
        'HBBrand', parent=styles['Normal'], fontName='Times-Bold', fontSize=18, textColor=NAVY, spaceAfter=2, leading=20
    )
    eyebrow_style = ParagraphStyle(
        'HBEyebrow', parent=styles['Normal'], fontName='Helvetica', fontSize=8, textColor=GOLD, spaceAfter=6
    )
    title_style = ParagraphStyle(
        'HBTitle', parent=styles['Normal'], fontName='Times-Roman', fontSize=14, textColor=NAVY, spaceAfter=4
    )
    meta_style = ParagraphStyle(
        'HBMeta', parent=styles['Normal'], fontName='Helvetica', fontSize=8.5, textColor=MUTED, spaceAfter=1
    )
    cell_style = ParagraphStyle(
        'HBCell', parent=styles['Normal'], fontName='Helvetica', fontSize=7.5, textColor=TEXT, leading=9
    )
    hdr_style = ParagraphStyle(
        'HBHdr', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=7.5, textColor=colors.white, leading=9
    )

    story = [
        Paragraph('HERRINGBONE', brand_style),
        Paragraph('ATELIER ADMINISTRATION  ·  BUSINESS INTELLIGENCE &amp; ANALYTICS', eyebrow_style),
        HRFlowable(width='100%', thickness=1.2, color=GOLD, spaceAfter=8),
        Paragraph(xml_escape(payload['title']), title_style),
        Paragraph(f"<b>Reporting Period:</b> {xml_escape(payload['period_label'])}", meta_style),
        Paragraph(f"<b>Generated:</b> {xml_escape(payload['generated_at'])}", meta_style),
        Spacer(1, 10),
    ]

    # Summary KPI Grid (4 columns per row as key/val pairs)
    summary_items = payload['summary']
    grid_rows = []
    pair_count = 4
    for i in range(0, len(summary_items), pair_count):
        chunk = summary_items[i:i + pair_count]
        row_cells = []
        for k, v in chunk:
            row_cells.append(
                Paragraph(
                    f'<font size="6.5" color="{MUTED_HEX}">{xml_escape(str(k).upper())}</font><br/>'
                    f'<font size="10" color="{NAVY_HEX}"><b>{xml_escape(str(v))}</b></font>',
                    styles['Normal'],
                )
            )
        while len(row_cells) < pair_count:
            row_cells.append('')
        grid_rows.append(row_cells)

    if grid_rows:
        available_w = doc.width
        summary_table = Table(grid_rows, colWidths=[available_w / pair_count] * pair_count)
        summary_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, -1), CREAM),
            ('BOX', (0, 0), (-1, -1), 0.75, BORDER),
            ('INNERGRID', (0, 0), (-1, -1), 0.5, BORDER),
            ('TOPPADDING', (0, 0), (-1, -1), 7),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
            ('LEFTPADDING', (0, 0), (-1, -1), 8),
            ('RIGHTPADDING', (0, 0), (-1, -1), 8),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ]))
        story.append(summary_table)
        story.append(Spacer(1, 14))

    # Data Table
    cols = payload['columns']
    table_data = [[Paragraph(xml_escape(str(c)), hdr_style) for c in cols]]
    for row in payload['rows'][:400]:
        table_data.append([Paragraph(xml_escape(str(v)), cell_style) for v in row])

    if len(table_data) == 1:
        table_data.append([Paragraph('No records found for the selected period and filters.', cell_style)] + [''] * (len(cols) - 1))

    col_w = doc.width / max(1, len(cols))
    data_table = Table(table_data, colWidths=[col_w] * len(cols), repeatRows=1)
    data_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), NAVY),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, CREAM]),
        ('GRID', (0, 0), (-1, -1), 0.4, BORDER),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(data_table)

    def _footer(canvas, doc_obj):
        canvas.saveState()
        canvas.setFont('Helvetica', 7.5)
        canvas.setFillColor(MUTED)
        canvas.drawString(16 * mm, 9 * mm, 'HERRINGBONE  ·  Confidential Administrative Report')
        canvas.drawRightString(landscape(A4)[0] - 16 * mm, 9 * mm, f'Page {doc_obj.page}')
        canvas.restoreState()

    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    return buf.getvalue()
