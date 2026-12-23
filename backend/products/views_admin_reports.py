"""
HERRINGBONE Admin Reports & Analytics API Views.

All endpoints strictly enforce `IsAdminUser` and delegate aggregation logic to
`products.services.report_service` and export rendering to
`products.services.report_export_service`.
"""

from django.http import HttpResponse
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.permissions import IsAdminUser
from .services import report_export_service as export_svc
from .services import report_service as rs


def _parse_context(request, default_range='30d'):
    period, err = rs.resolve_date_range(request.query_params, default_range=default_range)
    if err:
        return None, None, Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)
    filters, err = rs.resolve_common_filters(request.query_params)
    if err:
        return None, None, Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)
    return period, filters, None


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_filters(request):
    return Response(rs.get_filter_options())


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_overview(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    return Response(rs.build_overview_report(period, filters))


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_sales(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    data, err = rs.build_sales_report(period, filters, request.query_params)
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)
    return Response(data)


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_products(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    data, err = rs.build_products_report(period, filters, request.query_params, request=request)
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)
    data.pop('all_rows', None)
    return Response(data)


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_customers(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    data, err = rs.build_customers_report(period, filters, request.query_params)
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)
    data.pop('all_rows', None)
    return Response(data)


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_orders(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    data, err = rs.build_orders_report(period, filters, request.query_params)
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)
    data.pop('export_qs', None)
    return Response(data)


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_inventory(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    data, err = rs.build_inventory_report(period, filters, request.query_params)
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)
    data.pop('export_qs', None)
    data.pop('serialize_variant', None)
    return Response(data)


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_financial(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    return Response(rs.build_financial_report(period, filters))


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_coupons(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    data = rs.build_coupons_report(period, filters, request.query_params)
    data.pop('all_rows', None)
    return Response(data)


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_reviews(request):
    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp
    return Response(rs.build_reviews_report(period, filters, request.query_params))


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_reports_export(request, export_format=None):
    report_type = (request.query_params.get('report') or '').strip().lower()
    fmt = (
        export_format
        or request.query_params.get('export_format')
        or request.query_params.get('file_format')
        or 'csv'
    ).strip().lower()

    if report_type not in export_svc.VALID_EXPORT_REPORTS:
        return Response(
            {
                'error': f'Invalid report "{report_type}". Allowed: {", ".join(sorted(export_svc.VALID_EXPORT_REPORTS))}.'
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    if fmt not in export_svc.VALID_EXPORT_FORMATS:
        return Response(
            {
                'error': f'Invalid format "{fmt}". Allowed: {", ".join(sorted(export_svc.VALID_EXPORT_FORMATS))}.'
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    period, filters, err_resp = _parse_context(request)
    if err_resp:
        return err_resp

    payload, err = export_svc.build_export_payload(
        report_type, period, filters, request.query_params, request=request
    )
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)

    filename_base = f"herringbone-{report_type}-report-{period['start_date'].isoformat()}-to-{period['end_date'].isoformat()}"

    if fmt == 'csv':
        content = export_svc.render_csv(payload)
        resp = HttpResponse(content, content_type='text/csv; charset=utf-8')
        resp['Content-Disposition'] = f'attachment; filename="{filename_base}.csv"'
    elif fmt == 'xlsx':
        content = export_svc.render_xlsx(payload)
        resp = HttpResponse(
            content,
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        resp['Content-Disposition'] = f'attachment; filename="{filename_base}.xlsx"'
    else:  # pdf
        content = export_svc.render_pdf(payload)
        resp = HttpResponse(content, content_type='application/pdf')
        resp['Content-Disposition'] = f'attachment; filename="{filename_base}.pdf"'

    resp['X-Content-Type-Options'] = 'nosniff'
    return resp
