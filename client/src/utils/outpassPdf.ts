import { jsPDF } from 'jspdf';
import toastService from './toastService';

export function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export function exportOutpassToPDF(request: any, user: any) {
  try {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;
    const contentWidth = pageWidth - 2 * margin;

    doc.setFillColor(252, 252, 253);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setDrawColor(30, 27, 75);
    doc.setLineWidth(0.5);
    doc.rect(margin - 2, margin - 2, contentWidth + 4, pageHeight - 2 * margin + 4);

    doc.setFillColor(30, 27, 75);
    doc.rect(0, 0, pageWidth, 50, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.text("ST. JOSEPH'S INSTITUTION", 45, 22);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(180, 180, 200);
    doc.text('Hostel Administration & Security Division', 45, 30);

    doc.setFillColor(79, 70, 229);
    doc.rect(margin, 40, contentWidth, 12, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('OFFICIAL HOSTEL OUTPASS', pageWidth / 2, 48, { align: 'center' });

    doc.setTextColor(245, 245, 245);
    doc.setFontSize(50);
    doc.text('OFFICIAL ACCESS', pageWidth / 2, pageHeight / 2, { align: 'center', angle: 45 });

    doc.setTextColor(75, 85, 99);
    doc.setFontSize(9);
    doc.text(`PASS ID: OUT-${String(request.id).padStart(6, '0')}`, margin, 65);
    doc.text(`ISSUED: ${new Date().toLocaleString()}`, pageWidth - margin, 65, { align: 'right' });

    const qrCanvas = document.getElementById(`qr-canvas-preview-${request.id}`) as HTMLCanvasElement | null;
    if (qrCanvas) {
      try {
        doc.addImage(qrCanvas.toDataURL('image/png'), 'PNG', pageWidth - margin - 36, 70, 34, 34);
      } catch (e) {
        console.warn('Could not add QR to PDF', e);
      }
    }

    doc.setFillColor(243, 244, 246);
    doc.rect(margin, 70, 115, 25, 'F');
    doc.setTextColor(30, 27, 75);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text((user?.full_name || 'Student').toUpperCase(), margin + 5, 80);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`ID: ${user?.student_id || 'N/A'}`, margin + 5, 88);

    let y = 110;
    const details = [
      { label: 'Destination', value: request.destination },
      { label: 'Purpose', value: request.reason || 'Personal' },
      { label: 'Departure', value: new Date(request.departure_time).toLocaleString() },
      { label: 'Expected Return', value: new Date(request.expected_return_time).toLocaleString() },
      { label: 'Status', value: (request.status || 'PENDING').toUpperCase() },
    ];
    details.forEach((d, i) => {
      const bg = i % 2 === 0 ? 255 : 249;
      doc.setFillColor(bg, bg, bg);
      doc.rect(margin, y, contentWidth, 12, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(75, 85, 99);
      doc.text(d.label, margin + 5, y + 8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(17, 24, 39);
      doc.text(String(d.value), margin + 60, y + 8);
      y += 12;
    });

    if (['approved', 'active', 'closed'].includes(request.status)) {
      doc.setDrawColor(16, 185, 129);
      doc.rect(pageWidth - margin - 55, y + 10, 50, 20);
      doc.setTextColor(16, 185, 129);
      doc.setFontSize(12);
      doc.text('VALIDATED', pageWidth - margin - 30, y + 22, { align: 'center' });
    }

    const sigY = pageHeight - 30;
    doc.setDrawColor(200);
    doc.line(margin, sigY, margin + 50, sigY);
    doc.text('Warden Signature', margin + 25, sigY + 5, { align: 'center' });
    doc.line(pageWidth - margin - 50, sigY, pageWidth - margin, sigY);
    doc.text('Security Officer', pageWidth - margin - 25, sigY + 5, { align: 'center' });

    doc.save(`Outpass_${request.id}.pdf`);
    toastService.success('PDF generated successfully!');
  } catch (err) {
    console.error('PDF Export Error:', err);
    toastService.error('Failed to generate PDF. Please try again.');
  }
}

export function calculateRequestMetrics(requests: any[]) {
  const total = requests.length;
  const approved = requests.filter((r) => ['approved', 'active', 'closed'].includes(r.status)).length;
  const rejected = requests.filter((r) => r.status === 'rejected').length;
  const approvalRate = total > 0 ? Math.round((approved / total) * 100) : 0;
  let totalDuration = 0;
  let closedCount = 0;
  requests.forEach((r) => {
    if (r.status === 'closed' && r.actual_return_time) {
      const departure = r.departure_time ? new Date(r.departure_time) : new Date();
      totalDuration += Math.max(0, (new Date(r.actual_return_time).getTime() - departure.getTime()) / (1000 * 60 * 60));
      closedCount++;
    }
  });
  return { total, approved, rejected, approvalRate, averageDuration: closedCount > 0 ? Math.round(totalDuration / closedCount) : 0 };
}
