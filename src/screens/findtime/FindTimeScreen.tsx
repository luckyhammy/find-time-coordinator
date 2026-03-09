import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { v4 as uuidv4 } from 'uuid';
import { FindTimePlanner } from '../../ai/findtimePlanner';
import { FindTimeStorageService } from '../../storage/findtimeStorage';
import {
  AgentConstraint,
  Contact,
  Meeting,
  MeetingDuration,
  TimeProposal,
  TimeWindow,
} from '../../types';

const DURATIONS: MeetingDuration[] = [15, 30, 60];

function formatInTimezone(utcMs: number, timezone: string): string {
  return new Date(utcMs).toLocaleString(undefined, { timeZone: timezone });
}

/** Normalize date to seconds 00 (UTC). */
function toUTCSecondsZero(d: Date): number {
  const copy = new Date(d.getTime());
  copy.setUTCSeconds(0, 0);
  return copy.getTime();
}

function formatDateForDisplay(d: Date): string {
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTimeForDisplay(d: Date): string {
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** Check that input looks like a valid email (e.g. user@gmail.com, name@company.co). */
function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(trimmed);
}

export default function FindTimeScreen() {
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState<MeetingDuration>(30);
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [participantEmail, setParticipantEmail] = useState('');
  const [participants, setParticipants] = useState<Contact[]>([]);
  const [proposals, setProposals] = useState<TimeProposal[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [currentMeeting, setCurrentMeeting] = useState<Meeting | null>(null);
  const [selectedAvailabilityFor, setSelectedAvailabilityFor] = useState<'host' | string | null>(null);
  const [slotStartDate, setSlotStartDate] = useState<Date | null>(null);
  const [slotEndDate, setSlotEndDate] = useState<Date | null>(null);
  const [pickerVisible, setPickerVisible] = useState<'start-date' | 'start-time' | 'end-date' | 'end-time' | null>(null);
  const [pickerTempDate, setPickerTempDate] = useState<Date>(new Date());
  const [chatMessage, setChatMessage] = useState('');
  const [constraints, setConstraints] = useState<AgentConstraint[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [isProposing, setIsProposing] = useState(false);
  const [isSavingAvailability, setIsSavingAvailability] = useState(false);
  const [confirmSummary, setConfirmSummary] = useState<{
    time: string;
    summary: string;
    conflicts: { participantName: string; reason: string }[];
    recommendations: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadMeetings();
  }, []);

  const loadMeetings = async () => {
    try {
      const all = await FindTimeStorageService.getAllMeetings();
      setMeetings(all);
    } catch (e) {
      setError('Failed to load meetings');
    }
  };

  const createMeeting = async () => {
    if (!title.trim()) {
      Alert.alert('Error', 'Please enter a meeting title');
      return;
    }
    if (participants.length === 0) {
      Alert.alert('Error', 'Add at least one participant');
      return;
    }
    setError(null);
    setIsCreating(true);
    try {
      const hostId = uuidv4();
      const meeting: Meeting = {
        id: uuidv4(),
        title,
        duration,
        timezone,
        hostId,
        hostAvailability: null,
        participants: participants.map((contact) => ({
          id: uuidv4(),
          contact,
          status: 'pending',
          availability: null,
        })),
        status: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        confirmedTime: null,
      };
      await FindTimeStorageService.saveMeeting(meeting);
      setCurrentMeeting(meeting);
      setSelectedAvailabilityFor('host');
      await loadMeetings();
      Alert.alert('Success', 'Meeting created! Add availability for Host and each participant, then get proposals.');
    } catch (e) {
      setError('Failed to create meeting');
      Alert.alert('Error', 'Failed to create meeting');
    } finally {
      setIsCreating(false);
    }
  };

  const addParticipant = () => {
    const email = participantEmail.trim();
    if (!email) {
      Alert.alert('Invalid input', 'Please enter an email address.');
      return;
    }
    if (!isValidEmail(email)) {
      Alert.alert('Invalid email', 'Please enter a valid email (e.g. name@gmail.com or user@company.com).');
      return;
    }
    if (participants.some((p) => p.email.toLowerCase() === email.toLowerCase())) {
      Alert.alert('Already added', 'This email is already in the participant list.');
      return;
    }
    const name = email.split('@')[0];
    setParticipants([...participants, { id: uuidv4(), name, email }]);
    setParticipantEmail('');
  };

  const removeParticipant = (id: string) => {
    setParticipants(participants.filter((p) => p.id !== id));
  };

  /** Get availability windows for host or a participant (from current meeting only). */
  const getWindowsFor = (who: 'host' | string): TimeWindow[] => {
    if (!currentMeeting) return [];
    if (who === 'host') return currentMeeting.hostAvailability ?? [];
    const p = currentMeeting.participants.find((x) => x.id === who);
    return p?.availability ?? [];
  };

  const addTimeSlotFor = async () => {
    if (!currentMeeting || selectedAvailabilityFor == null) {
      Alert.alert('Error', 'Create a meeting and select who this slot is for.');
      return;
    }
    if (slotStartDate == null || slotEndDate == null) {
      Alert.alert('Choose time', 'Pick start and end date & time using the buttons above.');
      return;
    }
    const startMs = toUTCSecondsZero(slotStartDate);
    const endMs = toUTCSecondsZero(slotEndDate);
    if (endMs <= startMs) {
      Alert.alert('Invalid range', 'End time must be after start time.');
      return;
    }
    const newWindow: TimeWindow = { startTime: startMs, endTime: endMs };
    const existing = getWindowsFor(selectedAvailabilityFor);
    const updated = [...existing, newWindow];
    setIsSavingAvailability(true);
    if (selectedAvailabilityFor === 'host') {
      setCurrentMeeting((prev) => (prev ? { ...prev, hostAvailability: updated } : null));
    } else {
      setCurrentMeeting((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          participants: prev.participants.map((p) =>
            p.id === selectedAvailabilityFor ? { ...p, availability: updated, status: 'available' as const } : p
          ),
        };
      });
    }
    setSlotStartDate(null);
    setSlotEndDate(null);
    try {
      if (selectedAvailabilityFor === 'host') {
        await FindTimeStorageService.updateMeeting(currentMeeting.id, { hostAvailability: updated });
      } else {
        await FindTimeStorageService.updateParticipantAvailability(
          currentMeeting.id,
          selectedAvailabilityFor,
          updated
        );
      }
      const updatedMeeting = await FindTimeStorageService.getMeetingById(currentMeeting.id);
      if (updatedMeeting) setCurrentMeeting({ ...updatedMeeting });
    } catch (e) {
      Alert.alert('Error', 'Failed to save availability.');
      if (selectedAvailabilityFor === 'host') {
        setCurrentMeeting((prev) => (prev ? { ...prev, hostAvailability: existing } : null));
      } else {
        setCurrentMeeting((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            participants: prev.participants.map((p) =>
              p.id === selectedAvailabilityFor ? { ...p, availability: existing } : p
            ),
          };
        });
      }
    } finally {
      setIsSavingAvailability(false);
    }
  };

  const handlePickerChange = (_event: unknown, selectedDate: Date | undefined) => {
    if (selectedDate == null) {
      setPickerVisible(null);
      return;
    }
    const next = new Date(selectedDate.getTime());
    next.setSeconds(0, 0);
    if (pickerVisible === 'start-date') {
      setPickerTempDate(next);
      setPickerVisible('start-time');
      return;
    }
    if (pickerVisible === 'start-time') {
      const combined = new Date(pickerTempDate.getFullYear(), pickerTempDate.getMonth(), pickerTempDate.getDate(), next.getHours(), next.getMinutes(), 0, 0);
      setSlotStartDate(combined);
      setPickerVisible(null);
      return;
    }
    if (pickerVisible === 'end-date') {
      setPickerTempDate(next);
      setPickerVisible('end-time');
      return;
    }
    if (pickerVisible === 'end-time') {
      const combined = new Date(pickerTempDate.getFullYear(), pickerTempDate.getMonth(), pickerTempDate.getDate(), next.getHours(), next.getMinutes(), 0, 0);
      setSlotEndDate(combined);
      setPickerVisible(null);
      return;
    }
    setPickerVisible(null);
  };

  const pickerValue = (): Date => {
    if (pickerVisible === 'start-time') return slotStartDate ?? pickerTempDate;
    if (pickerVisible === 'end-time') return slotEndDate ?? pickerTempDate;
    if (pickerVisible === 'start-date') return slotStartDate ?? new Date();
    if (pickerVisible === 'end-date') return slotEndDate ?? new Date();
    return new Date();
  };

  const removeTimeSlotFor = async (who: 'host' | string, index: number) => {
    if (!currentMeeting) return;
    const existing = getWindowsFor(who);
    const updated = existing.filter((_, i) => i !== index);
    setIsSavingAvailability(true);
    if (who === 'host') {
      setCurrentMeeting((prev) => (prev ? { ...prev, hostAvailability: updated } : null));
    } else {
      setCurrentMeeting((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          participants: prev.participants.map((p) =>
            p.id === who ? { ...p, availability: updated } : p
          ),
        };
      });
    }
    try {
      if (who === 'host') {
        await FindTimeStorageService.updateMeeting(currentMeeting.id, { hostAvailability: updated });
      } else {
        await FindTimeStorageService.updateParticipantAvailability(currentMeeting.id, who, updated);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to remove slot.');
      if (who === 'host') {
        setCurrentMeeting((prev) => (prev ? { ...prev, hostAvailability: existing } : null));
      } else {
        setCurrentMeeting((prev) => {
          if (!prev) return null;
          return { ...prev, participants: prev.participants.map((p) => (p.id === who ? { ...p, availability: existing } : p)) };
        });
      }
    } finally {
      setIsSavingAvailability(false);
    }
  };

  const getAvailabilityMap = (): Map<string, TimeWindow[]> => {
    const map = new Map<string, TimeWindow[]>();
    if (!currentMeeting) return map;
    const hostW = currentMeeting.hostAvailability ?? [];
    if (hostW.length > 0) map.set(currentMeeting.hostId, hostW);
    currentMeeting.participants.forEach((p) => {
      const w = p.availability ?? [];
      if (w.length > 0) map.set(p.id, w);
    });
    return map;
  };

  const hasAnyAvailability = (): boolean => {
    if (!currentMeeting) return false;
    const hostW = currentMeeting.hostAvailability ?? [];
    if (hostW.length > 0) return true;
    return currentMeeting.participants.some((p) => (p.availability?.length ?? 0) > 0);
  };

  const getParticipantNames = (): Map<string, string> => {
    const names = new Map<string, string>();
    if (currentMeeting) {
      currentMeeting.participants.forEach((p) => names.set(p.id, p.contact.name));
      names.set(currentMeeting.hostId, 'Host');
    } else {
      participants.forEach((p) => names.set(p.id, p.name));
      names.set('host', 'Host');
    }
    return names;
  };

  const generateProposals = async () => {
    if (!currentMeeting) {
      Alert.alert('Error', 'Create a meeting first.');
      return;
    }
    if (!hasAnyAvailability()) {
      Alert.alert('Error', 'Add at least one availability window (for Host or a participant) first.');
      return;
    }
    setError(null);
    setIsProposing(true);
    setProposals([]);
    try {
      const availabilityMap = getAvailabilityMap();
      const result = FindTimePlanner.rankMeetingTimes(
        availabilityMap,
        constraints,
        duration,
        duration
      );
      setProposals(result.proposals);
      if (result.proposals.length === 0) {
        Alert.alert('No times found', result.reasoning || 'No overlapping availability.');
      }
    } catch (e) {
      setError('Failed to generate proposals');
      Alert.alert('Error', 'Failed to generate proposals');
    } finally {
      setIsProposing(false);
    }
  };

  const sendChatMessage = () => {
    if (!chatMessage.trim()) return;
    const newConstraints = FindTimePlanner.parseConstraints(chatMessage);
    setConstraints([...constraints, ...newConstraints]);
    setChatMessage('');
    if (newConstraints.length > 0) {
      Alert.alert('Constraints added', newConstraints.map((c) => c.value).join(', '));
    }
  };

  const confirmMeeting = async (proposal: TimeProposal) => {
    if (!currentMeeting) {
      Alert.alert('Error', 'Create a meeting first, then add availability and confirm a time.');
      return;
    }
    const availabilityMap = getAvailabilityMap();
    const participantNames = getParticipantNames();
    const conflictResult = FindTimePlanner.summarizeConflicts(
      availabilityMap,
      proposal.startTime,
      participantNames
    );
    try {
      await FindTimeStorageService.confirmMeetingTime(currentMeeting.id, proposal.startTime);
      setConfirmSummary({
        time: formatInTimezone(proposal.startTime, timezone),
        summary: conflictResult.summary,
        conflicts: conflictResult.conflicts.map((c) => ({
          participantName: c.participantName,
          reason: c.reason,
        })),
        recommendations: conflictResult.recommendations,
      });
      setProposals([]);
      await loadMeetings();
      setCurrentMeeting(null);
    } catch (e) {
      Alert.alert('Error', 'Failed to confirm meeting');
    }
  };

  const dismissConfirmSummary = () => setConfirmSummary(null);

  const hasProposalsRun = proposals.length > 0 || (hasAnyAvailability() && !isProposing);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <Text style={styles.title}>Find Time Coordinator</Text>
        {error && <View style={styles.errorBanner}><Text style={styles.errorText}>{error}</Text></View>}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>1. Create Coordination</Text>
          <TextInput
            style={styles.input}
            placeholder="Meeting title"
            value={title}
            onChangeText={setTitle}
          />
          <Text style={styles.label}>Duration (min):</Text>
          <View style={styles.chipContainer}>
            {DURATIONS.map((d) => (
              <TouchableOpacity
                key={d}
                style={[styles.chip, duration === d && styles.chipSelected]}
                onPress={() => setDuration(d)}
              >
                <Text style={[styles.chipText, duration === d && styles.chipTextSelected]}>
                  {d}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Timezone:</Text>
          <Text style={styles.hint}>{timezone}</Text>
          <Text style={styles.label}>Add Participants (2–5):</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.rowInput]}
              placeholder="Enter Email"
              value={participantEmail}
              onChangeText={setParticipantEmail}
              keyboardType="email-address"
            />
            <TouchableOpacity style={styles.addButton} onPress={addParticipant}>
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
          </View>
          {participants.map((p) => (
            <View key={p.id} style={styles.participantRow}>
              <Text style={styles.participantText}>• {p.name} ({p.email})</Text>
              <TouchableOpacity onPress={() => removeParticipant(p.id)}>
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity
            style={[styles.createButton, isCreating && styles.buttonDisabled]}
            onPress={createMeeting}
            disabled={isCreating}
          >
            {isCreating ? <ActivityIndicator color="#fff" /> : <Text style={styles.createButtonText}>Create Meeting</Text>}
          </TouchableOpacity>
          {currentMeeting && (
            <Text style={styles.successText}>Current: {currentMeeting.title}</Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>2. Collect Availability</Text>
          <Text style={styles.hint}>Each participant (and host) submits their own time windows. Tap the buttons to pick date and time (seconds 00).</Text>
          {!currentMeeting ? (
            <Text style={styles.emptyText}>Create a meeting above first, then add availability for Host and each participant.</Text>
          ) : (
            <>
              <Text style={styles.label}>Add availability for:</Text>
              <View style={styles.chipContainer}>
                <TouchableOpacity
                  style={[styles.chip, selectedAvailabilityFor === 'host' && styles.chipSelected]}
                  onPress={() => setSelectedAvailabilityFor('host')}
                >
                  <Text style={[styles.chipText, selectedAvailabilityFor === 'host' && styles.chipTextSelected]}>Host</Text>
                </TouchableOpacity>
                {currentMeeting.participants.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.chip, selectedAvailabilityFor === p.id && styles.chipSelected]}
                    onPress={() => setSelectedAvailabilityFor(p.id)}
                  >
                    <Text style={[styles.chipText, selectedAvailabilityFor === p.id && styles.chipTextSelected]}>{p.contact.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {selectedAvailabilityFor != null && (
                <>
                  <Text style={styles.label}>Choose time slot (seconds 00):</Text>
                  <View style={styles.pickerRow}>
                    <TouchableOpacity
                      style={[styles.pickerButton, !slotStartDate && styles.pickerButtonEmpty]}
                      onPress={() => setPickerVisible('start-date')}
                    >
                      <Text style={styles.pickerButtonLabel}>Start</Text>
                      <Text style={styles.pickerButtonValue}>
                        {slotStartDate ? `${formatDateForDisplay(slotStartDate)} ${formatTimeForDisplay(slotStartDate)}` : 'Tap to pick date & time'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.pickerButton, !slotEndDate && styles.pickerButtonEmpty]}
                      onPress={() => setPickerVisible('end-date')}
                    >
                      <Text style={styles.pickerButtonLabel}>End</Text>
                      <Text style={styles.pickerButtonValue}>
                        {slotEndDate ? `${formatDateForDisplay(slotEndDate)} ${formatTimeForDisplay(slotEndDate)}` : 'Tap to pick date & time'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  {pickerVisible != null && (
                    <DateTimePicker
                      value={pickerValue()}
                      mode={pickerVisible === 'start-date' || pickerVisible === 'end-date' ? 'date' : 'time'}
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      onChange={handlePickerChange}
                      minimumDate={
                        pickerVisible === 'start-date'
                          ? new Date()
                          : pickerVisible === 'end-date' && slotStartDate
                            ? slotStartDate
                            : pickerVisible === 'end-date'
                              ? new Date()
                              : undefined
                      }
                      is24Hour
                    />
                  )}
                  {Platform.OS === 'android' && pickerVisible != null && (
                    <TouchableOpacity style={styles.button} onPress={() => setPickerVisible(null)}>
                      <Text style={styles.buttonText}>Cancel picker</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.button, isSavingAvailability && styles.buttonDisabled]}
                    onPress={addTimeSlotFor}
                    disabled={isSavingAvailability}
                  >
                    {isSavingAvailability ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Add time slot</Text>}
                  </TouchableOpacity>
                  <Text style={styles.label}>
                    Slots added ({getWindowsFor(selectedAvailabilityFor).length}):
                  </Text>
                  {getWindowsFor(selectedAvailabilityFor).length === 0 ? (
                    <Text style={styles.emptyText}>No slots for this person yet. Pick start & end above, then tap "Add time slot".</Text>
                  ) : (
                    getWindowsFor(selectedAvailabilityFor).map((a, i) => (
                      <View key={`${a.startTime}-${i}`} style={styles.availabilityRow}>
                        <Text style={styles.timeText}>
                          {formatInTimezone(a.startTime, timezone)} – {formatInTimezone(a.endTime, timezone)}
                        </Text>
                        <TouchableOpacity onPress={() => removeTimeSlotFor(selectedAvailabilityFor, i)}>
                          <Text style={styles.removeText}>Remove</Text>
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </>
              )}
              {hasAnyAvailability() && (
                <TouchableOpacity
                  style={[styles.button, isProposing && styles.buttonDisabled]}
                  onPress={generateProposals}
                  disabled={isProposing}
                >
                  {isProposing ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.buttonText}>Get AI Proposals (top 3)</Text>
                  )}
                </TouchableOpacity>
              )}
              {!hasAnyAvailability() && (
                <Text style={styles.emptyText}>Add at least one time slot (Host or any participant) to get proposals.</Text>
              )}
            </>
          )}
        </View>

        {/* 3. Refine with AI */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>3. Refine with AI</Text>
          <Text style={styles.hint}>e.g. "Prefer afternoons", "Avoid Fridays", "Make it this week only"</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.rowInput]}
              placeholder="Ask AI..."
              value={chatMessage}
              onChangeText={setChatMessage}
            />
            <TouchableOpacity style={styles.sendButton} onPress={sendChatMessage}>
              <Text style={styles.sendButtonText}>Send</Text>
            </TouchableOpacity>
          </View>
          {constraints.length > 0 && (
            <Text style={styles.constraintsText}>
              Active: {constraints.map((c) => c.value).join(', ')}
            </Text>
          )}
        </View>

        {/* 4. Proposals & Confirm */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>4. AI Suggested Times</Text>
          {proposals.length === 0 && hasProposalsRun && !isProposing && (
            <Text style={styles.emptyText}>No overlapping times found. Add more availability or relax constraints.</Text>
          )}
          {proposals.map((p) => (
            <View key={p.id} style={styles.proposalCard}>
              <Text style={styles.proposalTime}>{formatInTimezone(p.startTime, timezone)}</Text>
              <Text style={styles.proposalReason}>{p.reasoning}</Text>
              <TouchableOpacity style={styles.confirmButton} onPress={() => confirmMeeting(p)}>
                <Text style={styles.confirmButtonText}>Select This Time</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>

        {/* Confirmation summary modal */}
        {confirmSummary && (
          <View style={styles.summaryOverlay}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Meeting confirmed</Text>
              <Text style={styles.summaryTime}>{confirmSummary.time}</Text>
              <Text style={styles.summaryStatus}>{confirmSummary.summary}</Text>
              {confirmSummary.conflicts.length > 0 && (
                <>
                  <Text style={styles.summarySubtitle}>Participant status:</Text>
                  {confirmSummary.conflicts.map((c, i) => (
                    <Text key={i} style={styles.conflictText}>{c.participantName}: {c.reason}</Text>
                  ))}
                  {confirmSummary.recommendations.length > 0 && (
                    <>
                      <Text style={styles.summarySubtitle}>Suggestions:</Text>
                      {confirmSummary.recommendations.map((r, i) => (
                        <Text key={i} style={styles.recommendationText}>{r}</Text>
                      ))}
                    </>
                  )}
                </>
              )}
              <TouchableOpacity style={styles.dismissButton} onPress={dismissConfirmSummary}>
                <Text style={styles.dismissButtonText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  scrollView: { flex: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 16, textAlign: 'center' },
  errorBanner: { backgroundColor: '#ffebee', padding: 12, borderRadius: 8, marginBottom: 12 },
  errorText: { color: '#c62828', fontSize: 14 },
  section: { backgroundColor: '#fff', padding: 16, borderRadius: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '600', marginBottom: 12 },
  label: { fontSize: 14, color: '#666', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, marginBottom: 12, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowInput: { flex: 1, marginBottom: 0, minWidth: 0 },
  pickerRow: { flexDirection: 'column', gap: 8, marginBottom: 12 },
  pickerButton: { borderWidth: 1, borderColor: '#007AFF', borderRadius: 8, padding: 12, backgroundColor: '#f9f9f9' },
  pickerButtonEmpty: { borderStyle: 'dashed', backgroundColor: '#fff' },
  pickerButtonLabel: { fontSize: 12, color: '#666', marginBottom: 4 },
  pickerButtonValue: { fontSize: 15, color: '#007AFF', fontWeight: '500' },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#007AFF' },
  chipSelected: { backgroundColor: '#007AFF' },
  chipText: { color: '#007AFF', fontSize: 14 },
  chipTextSelected: { color: '#fff' },
  participantRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 2 },
  participantText: { fontSize: 14 },
  removeText: { fontSize: 12, color: '#c62828' },
  addButton: {
    backgroundColor: '#34C759',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 72,
    flexShrink: 0,
  },
  addButtonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  button: { backgroundColor: '#007AFF', padding: 12, borderRadius: 8, alignItems: 'center', marginBottom: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  buttonDisabled: { opacity: 0.7 },
  timeText: { fontSize: 14, flex: 1 },
  availabilityRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 4 },
  createButton: { backgroundColor: '#FF9500', padding: 16, borderRadius: 8, alignItems: 'center', marginTop: 8 },
  createButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  successText: { color: '#2e7d32', fontSize: 12, marginTop: 8 },
  hint: { fontSize: 12, color: '#666', marginBottom: 8 },
  sendButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 72,
    flexShrink: 0,
  },
  sendButtonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  constraintsText: { fontSize: 12, color: '#007AFF', marginTop: 8 },
  emptyText: { color: '#666', fontStyle: 'italic', marginVertical: 8 },
  proposalCard: { backgroundColor: '#f9f9f9', padding: 12, borderRadius: 8, marginBottom: 8 },
  proposalTime: { fontSize: 16, fontWeight: '600' },
  proposalReason: { fontSize: 12, color: '#666', marginTop: 4 },
  confirmButton: { backgroundColor: '#34C759', padding: 10, borderRadius: 6, alignItems: 'center', marginTop: 8 },
  confirmButtonText: { color: '#fff', fontWeight: '600' },
  summaryOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  summaryCard: { backgroundColor: '#fff', borderRadius: 12, padding: 20 },
  summaryTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 8 },
  summaryTime: { fontSize: 18, color: '#007AFF', marginBottom: 8 },
  summaryStatus: { fontSize: 14, marginBottom: 12 },
  summarySubtitle: { fontSize: 14, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  conflictText: { fontSize: 12, color: '#666', marginLeft: 8 },
  recommendationText: { fontSize: 12, color: '#2e7d32', marginLeft: 8, marginTop: 2 },
  dismissButton: { backgroundColor: '#007AFF', padding: 12, borderRadius: 8, alignItems: 'center', marginTop: 16 },
  dismissButtonText: { color: '#fff', fontWeight: '600' },
});
