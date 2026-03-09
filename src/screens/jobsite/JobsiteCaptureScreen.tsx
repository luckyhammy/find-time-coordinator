import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert, Switch, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { v4 as uuidv4 } from 'uuid';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { JobsiteAIExtractor } from '../../ai/jobsiteExtractor';
import { JobsiteStorageService } from '../../storage/jobsiteStorage';
import { connectorRegistry } from '../../connectors/uploadConnector';
import { JobsiteProgressLog, Trade, ProgressStatus, LocationData, UploadStatus } from '../../types';

const TRADES: Trade[] = ['Electrical', 'Mechanical', 'GC', 'Other'];
const STATUSES: ProgressStatus[] = ['Not Started', 'In Progress', 'Blocked', 'Completed'];

export default function JobsiteCaptureScreen() {
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [location, setLocation] = useState<LocationData | null>(null);
  const [locationOptOut, setLocationOptOut] = useState(false);
  const [locationUnavailable, setLocationUnavailable] = useState(false);
  const [voiceNoteText, setVoiceNoteText] = useState('');
  const [project, setProject] = useState('');
  const [area, setArea] = useState('');
  const [trade, setTrade] = useState<Trade | null>(null);
  const [status, setStatus] = useState<ProgressStatus | null>(null);
  const [progressSummary, setProgressSummary] = useState('');
  const [risks, setRisks] = useState<string[]>([]);
  const [nextSteps, setNextSteps] = useState<string[]>([]);
  const [materialsOnSite, setMaterialsOnSite] = useState<string[]>([]);
  const [percentComplete, setPercentComplete] = useState<number | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [extractedConfidence, setExtractedConfidence] = useState<number>(0.5);
  const [isProcessing, setIsProcessing] = useState(false);
  const [logs, setLogs] = useState<JobsiteProgressLog[]>([]);
  const scrollViewRef = useRef<ScrollView>(null);

  useEffect(() => {
    loadLogs();
    requestPermissions();
  }, []);

  const requestPermissions = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please grant camera roll permissions to select photos.');
    }
  };

  const loadLogs = async () => {
    const allLogs = await JobsiteStorageService.getAllLogs();
    setLogs(allLogs);
  };

  const takePhoto = async () => {
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
    }
  };

  const getLocation = async () => {
    if (locationOptOut) return;
    setLocationUnavailable(false);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocation(null);
        setLocationUnavailable(true);
        return;
      }

      const loc = await Location.getCurrentPositionAsync({});
      setLocation({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        accuracy: loc.coords.accuracy,
        timestamp: loc.timestamp,
      });
    } catch (error) {
      setLocation(null);
      setLocationUnavailable(true);
    }
  };

  const processWithAI = async () => {
    if (!voiceNoteText.trim()) {
      Alert.alert('No input', 'Please enter a voice note or text description');
      return;
    }

    setIsProcessing(true);
    try {
      const result = await JobsiteAIExtractor.extract(voiceNoteText);
      const validation = JobsiteAIExtractor.validate(result);

      if (!validation.isValid) {
        Alert.alert('Validation failed', validation.errors.map((e: { message: string }) => e.message).join('\n'));
        setIsProcessing(false);
        return;
      }

      if (result.project) setProject(result.project);
      if (result.area) setArea(result.area);
      if (result.trade) setTrade(result.trade);
      if (result.status) setStatus(result.status);
      if (result.progress_summary) setProgressSummary(result.progress_summary);
      setRisks(result.risks);
      setNextSteps(result.next_steps);
      setMaterialsOnSite(result.materials_on_site);
      if (result.percent_complete !== null) setPercentComplete(result.percent_complete);
      setTags(result.tags);
      setExtractedConfidence(result.confidence);

      Alert.alert('Success', `AI extraction complete! Confidence: ${(result.confidence * 100).toFixed(0)}%`);
    } catch (error) {
      Alert.alert('Error', 'Failed to process with AI');
    }
    setIsProcessing(false);
  };

  const saveLog = async () => {
    const log: JobsiteProgressLog = {
      id: uuidv4(),
      photoUri,
      location: locationOptOut ? null : location,
      locationOptOut,
      voiceNote: { uri: null, duration: null, transcript: voiceNoteText },
      project: project || null,
      area: area || null,
      trade,
      status,
      progressSummary: progressSummary || null,
      risks,
      nextSteps,
      materialsOnSite,
      percentComplete,
      tags,
      confidence: extractedConfidence,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      uploadStatus: 'pending' as UploadStatus,
      uploadedAt: null,
    };

    await JobsiteStorageService.saveLog(log);
    const afterSave = await JobsiteStorageService.getAllLogs();
    const saved = afterSave.some((l) => l.id === log.id);
    if (!saved) {
      Alert.alert(
        'Save failed',
        'The log could not be saved. Storage may be unavailable (e.g. in some web or simulator environments).'
      );
      return;
    }
    setLogs(afterSave);
    resetForm();
    Alert.alert('Saved', 'Progress log saved successfully!');
    setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 200);
  };

  const uploadLog = async (logId: string, connectorId: string) => {
    const log = logs.find(l => l.id === logId);
    if (!log) return;

    await JobsiteStorageService.updateUploadStatus(logId, 'uploading');
    await loadLogs();

    const result = await connectorRegistry.upload(
      connectorId,
      { uri: log.photoUri || '', type: 'image' },
      log
    );

    if (result.success) {
      await JobsiteStorageService.markAsUploaded(logId);
    } else {
      await JobsiteStorageService.updateUploadStatus(logId, 'failed');
    }
    await loadLogs();
  };

  const resetForm = () => {
    setPhotoUri(null);
    setLocation(null);
    setVoiceNoteText('');
    setProject('');
    setArea('');
    setTrade(null);
    setStatus(null);
    setProgressSummary('');
    setRisks([]);
    setNextSteps([]);
    setMaterialsOnSite([]);
    setPercentComplete(null);
    setTags([]);
    setExtractedConfidence(0.5);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView ref={scrollViewRef} style={styles.scrollView}>
        <Text style={styles.title}>Jobsite Progress Capture</Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>1. Photo</Text>
          <View style={styles.photoButtons}>
            <TouchableOpacity style={styles.button} onPress={takePhoto}>
              <Text style={styles.buttonText}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.button} onPress={pickImage}>
              <Text style={styles.buttonText}>Choose Photo</Text>
            </TouchableOpacity>
          </View>
          {photoUri && <Text style={styles.successText}>Photo selected</Text>}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>2. Location</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Opt out of location:</Text>
            <Switch value={locationOptOut} onValueChange={setLocationOptOut} />
          </View>
          {!locationOptOut && (
            <TouchableOpacity style={styles.button} onPress={getLocation}>
              <Text style={styles.buttonText}>Get Location</Text>
            </TouchableOpacity>
          )}
          {location && <Text style={styles.successText}>Location: {location.latitude.toFixed(4)}, {location.longitude.toFixed(4)}</Text>}
          {locationUnavailable && !location && <Text style={styles.unavailableText}>Location unavailable</Text>}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>3. Voice Note / Description</Text>
          <TextInput
            style={styles.textArea}
            multiline
            numberOfLines={4}
            placeholder="Describe the progress..."
            value={voiceNoteText}
            onChangeText={setVoiceNoteText}
          />
          <TouchableOpacity 
            style={[styles.button, isProcessing && styles.buttonDisabled]} 
            onPress={processWithAI}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Process with AI</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>4. Review & Edit</Text>
          
          <TextInput style={styles.input} placeholder="Project name" value={project} onChangeText={setProject} />
          <TextInput style={styles.input} placeholder="Area" value={area} onChangeText={setArea} />

          <Text style={styles.label}>Trade:</Text>
          <View style={styles.chipContainer}>
            {TRADES.map(t => (
              <TouchableOpacity key={t} style={[styles.chip, trade === t && styles.chipSelected]} onPress={() => setTrade(t)}>
                <Text style={[styles.chipText, trade === t && styles.chipTextSelected]}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Status:</Text>
          <View style={styles.chipContainer}>
            {STATUSES.map(s => (
              <TouchableOpacity key={s} style={[styles.chip, status === s && styles.chipSelected]} onPress={() => setStatus(s)}>
                <Text style={[styles.chipText, status === s && styles.chipTextSelected]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput style={styles.input} placeholder="Progress summary" value={progressSummary} onChangeText={setProgressSummary} />
          <TextInput style={styles.input} placeholder="Percent complete (0-100)" keyboardType="numeric" value={percentComplete?.toString() || ''} onChangeText={(v) => setPercentComplete(v ? parseInt(v) : null)} />
          <Text style={styles.label}>Risks (comma separated):</Text>
          <TextInput style={styles.input} placeholder="Risks" value={risks.join(', ')} onChangeText={(v) => setRisks(v.split(',').map(t => t.trim()).filter(Boolean))} />
          <Text style={styles.label}>Next steps (comma separated):</Text>
          <TextInput style={styles.input} placeholder="Next steps" value={nextSteps.join(', ')} onChangeText={(v) => setNextSteps(v.split(',').map(t => t.trim()).filter(Boolean))} />
          <Text style={styles.label}>Materials on site (comma separated):</Text>
          <TextInput style={styles.input} placeholder="Materials on site" value={materialsOnSite.join(', ')} onChangeText={(v) => setMaterialsOnSite(v.split(',').map(t => t.trim()).filter(Boolean))} />
          <Text style={styles.label}>Tags (comma separated):</Text>
          <TextInput style={styles.input} placeholder="e.g. switchgear, rough-in, inspection" value={tags.join(', ')} onChangeText={(v) => setTags(v.split(',').map(t => t.trim()).filter(Boolean))} />
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={saveLog}>
          <Text style={styles.saveButtonText}>Save Progress Log</Text>
        </TouchableOpacity>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Saved Logs</Text>
          {logs.map(log => (
            <View key={log.id} style={styles.logItem}>
              <Text style={styles.logTitle}>{log.project || 'No project'} - {log.status || 'No status'}</Text>
              <Text style={styles.logMeta}>{log.percentComplete !== null ? `${log.percentComplete}% complete` : ''} | {log.uploadStatus}</Text>
              {log.uploadStatus === 'pending' && (
                <View style={styles.uploadButtons}>
                  <TouchableOpacity style={styles.uploadButton} onPress={() => uploadLog(log.id, 'procore')}>
                    <Text style={styles.uploadButtonText}>Upload to Procore</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.uploadButton} onPress={() => uploadLog(log.id, 'http')}>
                    <Text style={styles.uploadButtonText}>Upload via HTTP</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))}
          {logs.length === 0 && <Text style={styles.emptyText}>No logs saved yet</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  scrollView: { flex: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 16, textAlign: 'center' },
  section: { backgroundColor: '#fff', padding: 16, borderRadius: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '600', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  label: { fontSize: 14, color: '#666', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, marginBottom: 12, fontSize: 16 },
  textArea: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, marginBottom: 12, fontSize: 16, height: 100, textAlignVertical: 'top' },
  button: { backgroundColor: '#007AFF', padding: 12, borderRadius: 8, alignItems: 'center', marginBottom: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  buttonDisabled: { opacity: 0.6 },
  photoButtons: { flexDirection: 'row', gap: 12 },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: '#007AFF' },
  chipSelected: { backgroundColor: '#007AFF' },
  chipText: { color: '#007AFF', fontSize: 14 },
  chipTextSelected: { color: '#fff' },
  saveButton: { backgroundColor: '#34C759', padding: 16, borderRadius: 8, alignItems: 'center', marginBottom: 16 },
  saveButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  successText: { color: '#34C759', fontSize: 14, marginTop: 8 },
  logItem: { backgroundColor: '#f9f9f9', padding: 12, borderRadius: 8, marginBottom: 8 },
  logTitle: { fontSize: 16, fontWeight: '600' },
  logMeta: { fontSize: 12, color: '#666', marginTop: 4 },
  uploadButtons: { flexDirection: 'row', gap: 8, marginTop: 8 },
  uploadButton: { backgroundColor: '#007AFF', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6 },
  uploadButtonText: { color: '#fff', fontSize: 12 },
  emptyText: { color: '#999', textAlign: 'center', marginTop: 16 },
  unavailableText: { color: '#c62828', fontSize: 14, marginTop: 8 },
});
