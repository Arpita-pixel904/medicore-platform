import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RoleWorkspace } from '@/components/dashboards/RoleWorkspace';
import { ClinicalAssistantPanel } from '@/components/ai/ClinicalAssistantPanel';
import { canAccessRoute } from '@/lib/auth-guard';
import { SessionUser } from '@/lib/schemas';

const doctorUser: SessionUser = {
  id: 'doc-301',
  fullName: 'Dr. Rohan Kulkarni',
  role: 'DOCTOR',
  departmentId: 'dept-cardio',
};

const receptionistUser: SessionUser = {
  id: 'rec-201',
  fullName: 'Neha Verma',
  role: 'RECEPTIONIST',
  departmentId: 'dept-opd',
};

describe('Assessment 01: Role-Based Frontend & Record Visibility', () => {
  test('1. Main success path & record-relationship visibility for Doctor', () => {
    render(
      <RoleWorkspace
        user={doctorUser}
        title="Clinician Workspace"
        subtitle="Manage assigned encounters"
        allowedModules={['Assigned Encounters']}
      />
    );

    // Assigned patient (Aarav Sharma) clinical summary is visible
    expect(screen.getByText(/Essential Hypertension \(I10\)/i)).toBeInTheDocument();

    // Unassigned patient without consent (Meera Iyer) clinical summary is locked
    expect(
      screen.getByText(/Restricted \(No active care relationship\/role\)/i)
    ).toBeInTheDocument();
  });

  test('2. Authorization boundaries: Receptionist cannot see clinical notes or access Doctor route', () => {
    expect(canAccessRoute('RECEPTIONIST', '/portal/doctor')).toBe(false);
    expect(canAccessRoute('RECEPTIONIST', '/portal/receptionist')).toBe(true);

    render(
      <RoleWorkspace
        user={receptionistUser}
        title="Front Desk"
        subtitle="Scheduling"
        allowedModules={['Appointment Booking']}
      />
    );

    expect(screen.queryByText(/Essential Hypertension/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Restricted \(No active care relationship\/role\)/i)).toHaveLength(2);
  });

  test('3. Invalid input handling: Zod blocks malformed search query with safe error message', () => {
    render(
      <RoleWorkspace
        user={doctorUser}
        title="Clinician Workspace"
        subtitle="Manage assigned encounters"
        allowedModules={['Assigned Encounters']}
      />
    );

    const input = screen.getByLabelText(/Search records/i);
    fireEvent.change(input, { target: { value: '@@@###' } });
    fireEvent.submit(input.closest('form')!);

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Only letters, numbers, spaces, and hyphens allowed/i
    );
  });
});

describe('Assessment 01 AI Extension: Contextual Assistant & Graceful Degradation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('4a. Renders role-scoped AI response with source citations and feedback controls', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        answer: 'Summary: Controlled hypertension on Amlodipine 5mg.',
        citations: [
          {
            sourceId: 'ENC-9042',
            sourceType: 'ENCOUNTER',
            title: 'Cardiology Follow-up Note',
            snippet: 'BP 126/80 mmHg.',
          },
        ],
        degradedFallback: false,
        correlationId: 'corr-123',
      }),
    }) as jest.Mock;

    render(<ClinicalAssistantPanel role="DOCTOR" contextHint="/portal/doctor" />);

    fireEvent.change(screen.getByLabelText(/AI assistant prompt/i), {
      target: { value: 'Summarize Aarav Sharma encounter' },
    });
    fireEvent.click(screen.getByLabelText(/Send prompt/i));

    await waitFor(() => {
      expect(screen.getByText(/Controlled hypertension on Amlodipine 5mg/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/\[ENCOUNTER #ENC-9042\]/i)).toBeInTheDocument();

    const helpfulBtn = screen.getByLabelText(/Mark helpful/i);
    fireEvent.click(helpfulBtn);
    expect(helpfulBtn.className).toContain('text-teal-700');
  });

  test('4b. Failure path: AI service 503 triggers safe fallback without breaking workflow', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
    }) as jest.Mock;

    render(<ClinicalAssistantPanel role="DOCTOR" contextHint="/portal/doctor" />);

    fireEvent.change(screen.getByLabelText(/AI assistant prompt/i), {
      target: { value: 'Summarize encounter' },
    });
    fireEvent.click(screen.getByLabelText(/Send prompt/i));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        /AI Assistant is temporarily unavailable/i
      );
    });
  });
});